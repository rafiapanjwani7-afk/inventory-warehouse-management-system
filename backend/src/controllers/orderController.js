const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Warehouse = require('../models/Warehouse');
const { consumeEligibleBatches, startOfUtcDay } = require('../services/batchService');
const { syncStockAlert } = require('../services/inventoryAlertService');
const { recordActivity } = require('../services/activityService');
const { notifyRoles, notifyUsers } = require('../services/notificationService');

const makeOrderNumber = () => `ORD-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;

exports.create = async (req, res, next) => {
  const session = await mongoose.startSession();
  let createdOrder;
  try {
    await session.withTransaction(async () => {
      const { customerName, customerPhone, products } = req.body;
      if (!customerName || !customerPhone || !Array.isArray(products) || !products.length) throw Object.assign(new Error('Customer and at least one product are required'), { statusCode: 400 });
      const lines = [];
      const requested = new Map();
      for (const line of products) {
        if (!Number.isInteger(Number(line.quantity)) || Number(line.quantity) <= 0) throw Object.assign(new Error('Order quantities must be positive whole numbers'), { statusCode: 400 });
        if (!line.warehouse) throw Object.assign(new Error('A warehouse is required for every order item'), { statusCode: 400 });
        const warehouse = await Warehouse.findById(line.warehouse).select('_id').session(session);
        if (!warehouse) throw Object.assign(new Error('Selected warehouse was not found'), { statusCode: 404 });
        const product = await Product.findById(line.product).session(session);
        if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 });
        const key = `${product._id}:${line.warehouse}`;
        requested.set(key, (requested.get(key) || 0) + Number(line.quantity));
        const price = product.price;
        lines.push({ product: product._id, quantity: Number(line.quantity), price, totalAmount: price * Number(line.quantity), warehouse: line.warehouse });
      }
      for (const [key, quantity] of requested) {
        const [productId, warehouseId] = key.split(':');
        const [stock, product] = await Promise.all([
          Stock.findOne({ product: productId, warehouse: warehouseId }).session(session),
          Product.findById(productId).select('name trackExpiry').session(session)
        ]);
        if (!stock || stock.quantity < quantity) throw Object.assign(new Error(`Insufficient stock for ${product?.name || 'product'}`), { statusCode: 400 });
        if (product.trackExpiry) {
          const InventoryBatch = require('../models/InventoryBatch');
          const eligible = await InventoryBatch.aggregate([
            { $match: { product: new mongoose.Types.ObjectId(productId), warehouse: new mongoose.Types.ObjectId(warehouseId), quantity: { $gt: 0 }, expiryDate: { $gte: startOfUtcDay() } } },
            { $group: { _id: null, quantity: { $sum: '$quantity' } } }
          ]).session(session);
          if ((eligible[0]?.quantity || 0) < quantity) throw Object.assign(new Error(`Insufficient unexpired batch stock for ${product.name}`), { statusCode: 400 });
        }
      }
      const order = await Order.create([{ orderNumber: makeOrderNumber(), customerName, customerPhone, products: lines, createdBy: req.user._id, status: 'Pending' }], { session });
      await recordActivity(req, { action: 'order-created', module: 'orders', description: `Created sales order ${order[0].orderNumber}.`, relatedRecordId: order[0]._id, session });
      await notifyRoles(['superAdmin'], {
        type: 'order', title: 'New sales order',
        message: `Order ${order[0].orderNumber} is waiting to be processed.`,
        relatedType: 'Order', relatedId: order[0]._id,
        dedupeKey: `order-created:${order[0]._id}`
      }, session);
      createdOrder = order[0];
    });
    res.status(201).json(createdOrder);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.list = async (req, res, next) => {
  try {
    const filter = req.user.role === 'salesRepresentative' ? { createdBy: req.user._id } : {};
    if (req.user.role === 'warehouseManager') filter['products.warehouse'] = { $in: req.user.assignedWarehouses };
    const orders = await Order.find(filter).populate('createdBy', 'name email').populate('products.product', 'name sku price imageUrl image').populate('products.warehouse', 'name location').sort({ createdAt: -1 });
    res.json(orders.map(order => {
      const result = order.toObject();
      if (req.user.role === 'warehouseManager') {
        result.products = result.products.filter(line => req.user.assignedWarehouses.some(id => id.toString() === line.warehouse?._id?.toString()));
      }
      return result;
    }));
  } catch (error) { next(error); }
};

exports.get = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('createdBy', 'name email').populate('products.product', 'name sku price imageUrl image').populate('products.warehouse', 'name location');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (req.user.role === 'salesRepresentative' && order.createdBy._id.toString() !== req.user._id.toString()) return res.status(403).json({ message: 'Access denied' });
    const result = order.toObject();
    if (req.user.role === 'warehouseManager') {
      result.products = result.products.filter(line => req.user.assignedWarehouses.some(id => id.toString() === line.warehouse?._id?.toString()));
      if (!result.products.length) return res.status(403).json({ message: 'Access denied' });
    }
    res.json(result);
  } catch (error) { next(error); }
};

exports.updateStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedOrder;
  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
      if (req.user.role === 'warehouseManager'
        && order.products.some(line => !req.user.assignedWarehouses.some(id => id.toString() === line.warehouse.toString()))) {
        throw Object.assign(new Error('Access denied for one or more order warehouses'), { statusCode: 403 });
      }
      const { status } = req.body;
      if (!['Pending', 'Processing', 'Completed', 'Cancelled'].includes(status)) throw Object.assign(new Error('Invalid status'), { statusCode: 400 });
      const allowedTransition = (order.status === 'Pending' && ['Processing', 'Cancelled'].includes(status))
        || (order.status === 'Processing' && status === 'Completed');
      if (!allowedTransition) throw Object.assign(new Error(`Cannot change order from ${order.status} to ${status}`), { statusCode: 400 });
      if (status === 'Processing') {
        const quantities = new Map();
        for (const line of order.products) {
          const key = `${line.product}:${line.warehouse}`;
          quantities.set(key, (quantities.get(key) || 0) + line.quantity);
        }
        for (const [key, quantity] of quantities) {
          const [productId, warehouseId] = key.split(':');
          const allocations = await consumeEligibleBatches({
  product: productId,
  warehouse: warehouseId,
  quantity,
  session
});

const updatedStock = await Stock.findOneAndUpdate(
  {
    product: productId,
    warehouse: warehouseId,
    quantity: { $gte: quantity }
  },
  {
    $inc: { quantity: -quantity }
  },
  {
    new: true,
    session,
    runValidators: true
  }
);

if (!updatedStock) {
  throw Object.assign(
    new Error('Insufficient stock to process order'),
    { statusCode: 400 }
  );
}

          await StockTransaction.create([{
            product: productId, warehouse: warehouseId, transactionType: 'stock-out',
            quantity, note: `Sales order ${order.orderNumber}`, batchReference: allocations.map(item => item.batchNumber).join(', '), batchAllocations: allocations, performedBy: req.user._id
          }], { session });
          await syncStockAlert({
  productId,
  warehouseId,
  quantity: updatedStock.quantity,
  session
});
        }
      }
      order.status = status;
      await order.save({ session });
      await recordActivity(req, { action: `order-${status.toLowerCase()}`, module: 'orders', description: `Order ${order.orderNumber} changed to ${status}.`, relatedRecordId: order._id, session });
      await notifyUsers([order.createdBy], {
        type: 'order', title: `Order ${status.toLowerCase()}`,
        message: `Order ${order.orderNumber} is now ${status}.`,
        relatedType: 'Order', relatedId: order._id,
        dedupeKey: `order-status:${order._id}:${status}`
      }, session);
      updatedOrder = order;
    });
    res.json(updatedOrder);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.cancel = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (req.user.role === 'salesRepresentative' && order.createdBy.toString() !== req.user._id.toString()) return res.status(403).json({ message: 'Access denied' });
    if (order.status !== 'Pending') return res.status(400).json({ message: 'Only Pending orders can be cancelled' });
    order.status = 'Cancelled';
    await order.save();
    await recordActivity(req, { action: 'order-cancelled', module: 'orders', description: `Cancelled order ${order.orderNumber}.`, relatedRecordId: order._id });
    res.json(order);
  } catch (error) { next(error); }
};
