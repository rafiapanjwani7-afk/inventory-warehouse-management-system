const mongoose = require('mongoose');
const InventoryBatch = require('../models/InventoryBatch');
const Product = require('../models/Product');
const Stock = require('../models/Stock');
const Warehouse = require('../models/Warehouse');
const StockTransaction = require('../models/StockTransaction');
const { addBatch, startOfUtcDay } = require('../services/batchService');
const { syncStockAlert } = require('../services/inventoryAlertService');
const { recordActivity } = require('../services/activityService');

const warningDays = Math.max(1, Number(process.env.EXPIRY_WARNING_DAYS) || 30);
const statusFor = expiryDate => {
  const expiryDay = new Date(expiryDate);
  expiryDay.setUTCHours(0, 0, 0, 0);
  const daysRemaining = (expiryDay.getTime() - startOfUtcDay().getTime()) / 86400000;
  if (daysRemaining < 0) return 'Expired';
  if (daysRemaining <= warningDays) return 'Expiring Soon';
  return 'Valid';
};

const bucketFor = expiryDate => {
  const expiryDay = new Date(expiryDate);
  expiryDay.setUTCHours(0, 0, 0, 0);
  const daysRemaining = Math.ceil((expiryDay.getTime() - startOfUtcDay().getTime()) / 86400000);
  if (daysRemaining < 0) return 'Expired';
  if (daysRemaining <= 30) return '30 Days';
  if (daysRemaining <= 60) return '60 Days';
  if (daysRemaining <= 90) return '90 Days';
  return 'Valid';
};

const accessibleWarehouseFilter = user => user.role === 'warehouseManager'
  ? { warehouse: { $in: user.assignedWarehouses } }
  : {};

exports.listBatches = async (req, res, next) => {
  try {
    const filter = { ...accessibleWarehouseFilter(req.user) };
    if (req.query.warehouse) {
      if (req.user.role === 'warehouseManager' && !req.user.assignedWarehouses.some(id => id.toString() === req.query.warehouse)) {
        return res.status(403).json({ message: 'Access denied for this warehouse' });
      }
      filter.warehouse = req.query.warehouse;
    }
    if (req.query.product) filter.product = req.query.product;
    const batches = await InventoryBatch.find(filter)
      .populate('product', 'name sku category imageUrl image')
      .populate('warehouse', 'name location')
      .sort({ expiryDate: 1, createdAt: 1 });
    const items = batches.map(batch => ({ ...batch.toObject(), status: statusFor(batch.expiryDate) }));
    const status = req.query.status;
    res.json(status ? items.filter(batch => batch.status === status) : items);
  } catch (error) { next(error); }
};

exports.summary = async (req, res, next) => {
  try {
    const batches = await InventoryBatch.find({
      ...accessibleWarehouseFilter(req.user),
      quantity: { $gt: 0 }
    }).populate('product', 'name sku imageUrl image').populate('warehouse', 'name');
    const items = batches.map(batch => ({ ...batch.toObject(), status: statusFor(batch.expiryDate) }));
    const buckets = {
      expired: items.filter(item => bucketFor(item.expiryDate) === 'Expired'),
      within30: items.filter(item => bucketFor(item.expiryDate) === '30 Days'),
      within60: items.filter(item => bucketFor(item.expiryDate) === '60 Days'),
      within90: items.filter(item => bucketFor(item.expiryDate) === '90 Days')
    };
    res.json({
      expired: items.filter(item => item.status === 'Expired'),
      expiringSoon: items.filter(item => item.status === 'Expiring Soon'),
      valid: items.filter(item => item.status === 'Valid'),
      within30: buckets.within30,
      within60: buckets.within60,
      within90: buckets.within90,
      expiredQuantity: buckets.expired.reduce((sum, item) => sum + item.quantity, 0),
      within30Quantity: buckets.within30.reduce((sum, item) => sum + item.quantity, 0),
      within60Quantity: buckets.within60.reduce((sum, item) => sum + item.quantity, 0),
      within90Quantity: buckets.within90.reduce((sum, item) => sum + item.quantity, 0),
      expiringSoonQuantity: items.filter(item => item.status === 'Expiring Soon').reduce((sum, item) => sum + item.quantity, 0),
      warningDays
    });
  } catch (error) { next(error); }
};

exports.receiveBatch = async (req, res, next) => {
  const session = await mongoose.startSession();
  let createdBatch;
  try {
    await session.withTransaction(async () => {
      const { product, warehouse, batchNumber, expiryDate, quantity, note } = req.body;
      const amount = Number(quantity);
      if (!Number.isInteger(amount) || amount <= 0) throw Object.assign(new Error('Quantity must be a positive whole number'), { statusCode: 400 });
      const normalizedBatchNumber = String(batchNumber || '').trim();
      if (!normalizedBatchNumber) throw Object.assign(new Error('Batch / lot number is required'), { statusCode: 400 });
      if (!product || !warehouse) throw Object.assign(new Error('Product and warehouse are required'), { statusCode: 400 });
      const parsedExpiry = new Date(expiryDate);
      if (!expiryDate || Number.isNaN(parsedExpiry.getTime())) throw Object.assign(new Error('A valid expiry date is required'), { statusCode: 400 });
      if (req.user.role === 'warehouseManager' && !req.user.assignedWarehouses.some(id => id.toString() === String(warehouse))) {
        throw Object.assign(new Error('Access denied for this warehouse'), { statusCode: 403 });
      }
      const item = await Product.findById(product).session(session);
      if (!item) throw Object.assign(new Error('Product not found'), { statusCode: 404 });
      if (!item.trackExpiry) throw Object.assign(new Error('Enable expiry tracking on this product before receiving batches'), { statusCode: 400 });
      const warehouseDocument = await Warehouse.findById(warehouse).session(session);
      if (!warehouseDocument) throw Object.assign(new Error('Warehouse not found'), { statusCode: 404 });
      if (parsedExpiry < startOfUtcDay()) throw Object.assign(new Error('Expired batches cannot be received'), { statusCode: 400 });
      const duplicate = await InventoryBatch.findOne({ product, warehouse, batchNumber: normalizedBatchNumber }).session(session);
      if (duplicate) throw Object.assign(new Error(`Batch ${normalizedBatchNumber} already exists for this product and warehouse`), { statusCode: 409 });
      const batch = await addBatch({ product, warehouse, batchNumber: normalizedBatchNumber, expiryDate: parsedExpiry, quantity: amount, createdBy: req.user._id, session });
      batch.receivedQuantity = amount;
      batch.availableQuantity = amount;
      batch.quantity = amount;
      batch.note = typeof note === 'string' ? note.trim() : '';
      batch.receivedBy = req.user._id;
      batch.receivedAt = new Date();
      await batch.save({ session });
      const stock = await Stock.findOneAndUpdate(
        { product, warehouse },
        { $inc: { quantity: amount } },
        { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true, session }
      );
      await StockTransaction.create([{
        product, warehouse, transactionType: 'stock-in', quantity: amount,
        note: note?.trim() || `Received batch ${normalizedBatchNumber}`,
        batchReference: normalizedBatchNumber,
        batchAllocations: [{ batchNumber: normalizedBatchNumber, expiryDate: parsedExpiry, quantity: amount }],
        performedBy: req.user._id
      }], { session });
      await syncStockAlert({ productId: product, warehouseId: warehouse, quantity: stock.quantity, session });
      await recordActivity(req, {
        action: 'batch-received', module: 'expiry',
        description: `Received batch ${batchNumber} of ${item.name} (${amount} units).`,
        relatedRecordId: batch._id, session
      });
      createdBatch = batch;
    });
    res.status(201).json(createdBatch);
  } catch (error) { next(error); } finally { await session.endSession(); }
};
