const mongoose = require('mongoose');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const { syncStockAlert } = require('../services/inventoryAlertService');
const { consumeEligibleBatches, addBatch, startOfUtcDay } = require('../services/batchService');
const { recordActivity } = require('../services/activityService');
const { STOCK_STATUSES, decorateStock } = require('../services/stockStatusService');

const canAccessWarehouse = (req, warehouseId) =>
  req.user.role === 'superAdmin' || req.user.role === 'supplier' ||
  req.user.assignedWarehouses.some(id => id.toString() === warehouseId.toString());

exports.stockIn = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedStock;
  try {
    await session.withTransaction(async () => {
      const { product, warehouse, quantity, note, batchNumber, expiryDate } = req.body;
      if (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0) throw Object.assign(new Error('Quantity must be a positive whole number'), { statusCode: 400 });
      if (req.user.role === 'warehouseManager' && !canAccessWarehouse(req, warehouse)) throw Object.assign(new Error('Access denied for this warehouse'), { statusCode: 403 });
      const productDocument = await Product.findById(product).session(session);
      if (!productDocument) throw Object.assign(new Error('Product not found'), { statusCode: 404 });
      if (productDocument.trackExpiry) {
        const batchExpiry = new Date(expiryDate);
        if (Number.isNaN(batchExpiry.getTime()) || batchExpiry < startOfUtcDay()) {
          throw Object.assign(new Error('A valid expiry date of today or later is required for this product'), { statusCode: 400 });
        }
          await addBatch({ product, warehouse, batchNumber, expiryDate, quantity: Number(quantity), createdBy: req.user._id, session });
      }
      const stock = await Stock.findOneAndUpdate(
        { product, warehouse },
        { $inc: { quantity: Number(quantity) } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, session }
      );
      await StockTransaction.create([{ product, warehouse, transactionType: 'stock-in', quantity: Number(quantity), note: note || (batchNumber ? `Received batch ${batchNumber}` : ''), batchReference: batchNumber || '', batchAllocations: batchNumber ? [{ batchNumber, expiryDate: new Date(expiryDate), quantity: Number(quantity) }] : [], performedBy: req.user._id }], { session });
      await syncStockAlert({ productId: product, warehouseId: warehouse, quantity: stock.quantity, session });
      await recordActivity(req, { action: 'stock-in', module: 'inventory', description: `Received ${quantity} units of ${productDocument.name}.`, relatedRecordId: product, session });
      updatedStock = stock.quantity;
    });
    res.json({ message: 'Stock added successfully', quantity: updatedStock });
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.stockOut = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedStock;
  try {
    await session.withTransaction(async () => {
      const { product, warehouse, quantity, note } = req.body;
      if (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0) throw Object.assign(new Error('Quantity must be a positive whole number'), { statusCode: 400 });
      if (req.user.role === 'warehouseManager' && !canAccessWarehouse(req, warehouse)) throw Object.assign(new Error('Access denied for this warehouse'), { statusCode: 403 });
      const stock = await Stock.findOne({ product, warehouse }).session(session);
      if (!stock || stock.quantity < Number(quantity)) throw Object.assign(new Error('Insufficient stock'), { statusCode: 400 });
      const allocations = await consumeEligibleBatches({ product, warehouse, quantity: Number(quantity), session });
      stock.quantity -= Number(quantity);
      await stock.save({ session });
      await StockTransaction.create([{ product, warehouse, transactionType: 'stock-out', quantity: Number(quantity), note, batchReference: allocations.map(item => item.batchNumber).join(', '), batchAllocations: allocations, performedBy: req.user._id }], { session });
      await syncStockAlert({ productId: product, warehouseId: warehouse, quantity: stock.quantity, session });
      const productDocument = await Product.findById(product).select('name').session(session);
      await recordActivity(req, { action: 'stock-out', module: 'inventory', description: `Issued ${quantity} units of ${productDocument?.name || 'product'}.`, relatedRecordId: product, session });
      updatedStock = stock.quantity;
    });
    res.json({ message: 'Stock removed successfully', quantity: updatedStock });
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.listStock = async (req, res, next) => {
  try {
    if (req.user.role === 'supplier') {
      return res.status(403).json({ message: 'Suppliers cannot access internal warehouse stock records' });
    }
    const filter = {};
    if (req.query.warehouse) filter.warehouse = req.query.warehouse;
    if (req.query.product) filter.product = req.query.product;
    if (req.user.role === 'warehouseManager') filter.warehouse = { $in: req.user.assignedWarehouses };
    if (req.query.status && !STOCK_STATUSES.includes(req.query.status)) {
      return res.status(400).json({ message: 'Invalid stock status filter' });
    }
    const stock = await Stock.find(filter).populate('product').populate('warehouse', 'name location');
    const items = stock.map(decorateStock);
    res.json(req.query.status ? items.filter(item => item.stockStatus === req.query.status) : items);
  } catch (error) { next(error); }
};

exports.lowStock = async (req, res, next) => {
  try {
    const filter = req.user.role === 'warehouseManager' ? { warehouse: { $in: req.user.assignedWarehouses } } : {};
    const stock = await Stock.find(filter).populate('product').populate('warehouse', 'name location');
    res.json(stock.map(decorateStock).filter(item => item.stockStatus !== 'In Stock'));
  } catch (error) { next(error); }
};

exports.transactions = async (req, res, next) => {
  try {
    if (!['superAdmin', 'warehouseManager'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const filter = {};
    if (req.query.warehouse) filter.warehouse = req.query.warehouse;
    if (req.query.product) filter.product = req.query.product;
    if (req.query.type) filter.transactionType = req.query.type;
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = new Date(req.query.from);
      if (req.query.to) filter.date.$lte = new Date(req.query.to);
    }
    if (req.user.role === 'warehouseManager') filter.warehouse = { $in: req.user.assignedWarehouses };
    res.json(await StockTransaction.find(filter).populate('product', 'name sku imageUrl image').populate('warehouse', 'name location').populate('performedBy', 'name').sort({ date: -1 }).limit(500));
  } catch (error) { next(error); }
};
