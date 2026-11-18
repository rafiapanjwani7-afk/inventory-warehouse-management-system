const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');

const makeOrderNumber = () => `ORD-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;

exports.create = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const { customerName, customerPhone, products } = req.body;
      if (!customerName || !customerPhone || !Array.isArray(products) || !products.length) throw Object.assign(new Error('Customer and at least one product are required'), { statusCode: 400 });
      const lines = [];
      for (const line of products) {
        if (!line.quantity || Number(line.quantity) <= 0) throw Object.assign(new Error('Order quantities must be positive'), { statusCode: 400 });
        const product = await Product.findById(line.product).session(session);
        if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 });
        const stock = await Stock.findOne({ product: product._id, warehouse: line.warehouse }).session(session);
        if (!stock || stock.quantity < Number(line.quantity)) throw Object.assign(new Error(`Insufficient stock for ${product.name}`), { statusCode: 400 });
        const price = product.price;
        lines.push({ product: product._id, quantity: Number(line.quantity), price, totalAmount: price * Number(line.quantity), warehouse: line.warehouse });
      }
      const order = await Order.create([{ orderNumber: makeOrderNumber(), customerName, customerPhone, products: lines, createdBy: req.user._id, status: 'Pending' }], { session });
      res.status(201).json(order[0]);
    });
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.list = async (req, res, next) => {
  try {
    const filter = req.user.role === 'salesRepresentative' ? { createdBy: req.user._id } : {};
    res.json(await Order.find(filter).populate('createdBy', 'name email').populate('products.product', 'name sku price').populate('products.warehouse', 'name location').sort({ createdAt: -1 }));
  } catch (error) { next(error); }
};

exports.get = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('createdBy', 'name email').populate('products.product', 'name sku price').populate('products.warehouse', 'name location');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (req.user.role === 'salesRepresentative' && order.createdBy._id.toString() !== req.user._id.toString()) return res.status(403).json({ message: 'Access denied' });
    res.json(order);
  } catch (error) { next(error); }
};

exports.updateStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
      const { status } = req.body;
      if (!['Pending', 'Processing', 'Completed', 'Cancelled'].includes(status)) throw Object.assign(new Error('Invalid status'), { statusCode: 400 });
      if (status === 'Processing') {
        if (order.status !== 'Pending') throw Object.assign(new Error('Only Pending orders can enter Processing'), { statusCode: 400 });
        for (const line of order.products) {
          const stock = await Stock.findOne({ product: line.product, warehouse: line.warehouse }).session(session);
          if (!stock || stock.quantity < line.quantity) throw Object.assign(new Error('Insufficient stock to process order'), { statusCode: 400 });
        }
        for (const line of order.products) {
          await Stock.findOneAndUpdate({ product: line.product, warehouse: line.warehouse }, { $inc: { quantity: -line.quantity } }, { runValidators: true, session });
          await StockTransaction.create([{ product: line.product, warehouse: line.warehouse, transactionType: 'stock-out', quantity: line.quantity, note: `Sales order ${order.orderNumber}`, performedBy: req.user._id }], { session });
        }
      }
      if (status === 'Processing' && order.status !== 'Pending') throw Object.assign(new Error('Order has already been processed'), { statusCode: 400 });
      if (['Completed', 'Cancelled'].includes(order.status)) throw Object.assign(new Error(`Cannot change ${order.status} order`), { statusCode: 400 });
      order.status = status;
      await order.save({ session });
      res.json(order);
    });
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
    res.json(order);
  } catch (error) { next(error); }
};
