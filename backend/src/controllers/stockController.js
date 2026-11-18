const mongoose = require('mongoose');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');

const canAccessWarehouse = (req, warehouseId) =>
  req.user.role === 'admin' || req.user.role === 'supplier' ||
  req.user.assignedWarehouses.some(id => id.toString() === warehouseId.toString());

exports.stockIn = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const { product, warehouse, quantity, note } = req.body;
      if (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0) throw Object.assign(new Error('Quantity must be a positive whole number'), { statusCode: 400 });
      if (req.user.role === 'warehouseManager' && !canAccessWarehouse(req, warehouse)) throw Object.assign(new Error('Access denied for this warehouse'), { statusCode: 403 });
      const stock = await Stock.findOneAndUpdate(
        { product, warehouse },
        { $inc: { quantity: Number(quantity) } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, session }
      );
      await StockTransaction.create([{ product, warehouse, transactionType: 'stock-in', quantity: Number(quantity), note, performedBy: req.user._id }], { session });
      res.json({ message: 'Stock added successfully', quantity: stock.quantity });
    });
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.stockOut = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const { product, warehouse, quantity, note } = req.body;
      if (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0) throw Object.assign(new Error('Quantity must be a positive whole number'), { statusCode: 400 });
      if (req.user.role === 'warehouseManager' && !canAccessWarehouse(req, warehouse)) throw Object.assign(new Error('Access denied for this warehouse'), { statusCode: 403 });
      const stock = await Stock.findOne({ product, warehouse }).session(session);
      if (!stock || stock.quantity < Number(quantity)) throw Object.assign(new Error('Insufficient stock'), { statusCode: 400 });
      stock.quantity -= Number(quantity);
      await stock.save({ session });
      await StockTransaction.create([{ product, warehouse, transactionType: 'stock-out', quantity: Number(quantity), note, performedBy: req.user._id }], { session });
      res.json({ message: 'Stock removed successfully', quantity: stock.quantity });
    });
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.listStock = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.warehouse) filter.warehouse = req.query.warehouse;
    if (req.query.product) filter.product = req.query.product;
    if (req.user.role === 'warehouseManager') filter.warehouse = { $in: req.user.assignedWarehouses };
    res.json(await Stock.find(filter).populate('product').populate('warehouse', 'name location'));
  } catch (error) { next(error); }
};

exports.lowStock = async (req, res, next) => {
  try {
    const filter = req.user.role === 'warehouseManager' ? { warehouse: { $in: req.user.assignedWarehouses } } : {};
    const stock = await Stock.find(filter).populate('product').populate('warehouse', 'name location');
    res.json(stock.filter(item => item.product && item.quantity <= item.product.lowStockLimit));
  } catch (error) { next(error); }
};

exports.transactions = async (req, res, next) => {
  try {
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
    res.json(await StockTransaction.find(filter).populate('product', 'name sku').populate('warehouse', 'name location').populate('performedBy', 'name').sort({ date: -1 }).limit(500));
  } catch (error) { next(error); }
};
