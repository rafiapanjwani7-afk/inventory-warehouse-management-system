const mongoose = require('mongoose');
const StockTransfer = require('../models/StockTransfer');
const Stock = require('../models/Stock');
const Product = require('../models/Product');
const StockTransaction = require('../models/StockTransaction');
const { consumeEligibleBatches, addBatch } = require('../services/batchService');
const { syncStockAlert } = require('../services/inventoryAlertService');
const { recordActivity } = require('../services/activityService');
const { notifyRoles, notifyUsers } = require('../services/notificationService');
const User = require('../models/User');

const canAccess = (user, warehouseId) => user.role === 'superAdmin'
  || user.assignedWarehouses.some(id => id.toString() === warehouseId.toString());

exports.list = async (req, res, next) => {
  try {
    const filter = req.user.role === 'warehouseManager'
      ? { $or: [{ sourceWarehouse: { $in: req.user.assignedWarehouses } }, { destinationWarehouse: { $in: req.user.assignedWarehouses } }] }
      : {};
    const transfers = await StockTransfer.find(filter)
      .populate('product', 'name sku trackExpiry imageUrl image')
      .populate('sourceWarehouse', 'name location')
      .populate('destinationWarehouse', 'name location')
      .populate('requestedBy', 'name')
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1 });
    res.json(transfers);
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const { product, sourceWarehouse, destinationWarehouse, quantity, referenceNumber, note } = req.body;
    if (!product || !sourceWarehouse || !destinationWarehouse || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      return res.status(400).json({ message: 'Product, source, destination, and positive whole-number quantity are required' });
    }
    if (sourceWarehouse === destinationWarehouse) return res.status(400).json({ message: 'Source and destination warehouses must differ' });
    // A warehouse manager initiates a transfer from their own warehouse.
    // The destination manager can receive it independently after dispatch.
    if (req.user.role === 'warehouseManager' && !canAccess(req.user, sourceWarehouse)) {
      return res.status(403).json({ message: 'You can only request transfers from your assigned warehouse' });
    }
    const [item, source, destination, stock] = await Promise.all([
      Product.findById(product),
      require('../models/Warehouse').findById(sourceWarehouse),
      require('../models/Warehouse').findById(destinationWarehouse),
      Stock.findOne({ product, warehouse: sourceWarehouse })
    ]);
    if (!item || !source || !destination) return res.status(404).json({ message: 'Product or warehouse not found' });
    if (!stock || stock.quantity < Number(quantity)) return res.status(400).json({ message: 'Insufficient source stock' });
    const transfer = await StockTransfer.create({
      product, sourceWarehouse, destinationWarehouse, quantity: Number(quantity),
      referenceNumber: referenceNumber || `TR-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      note, requestedBy: req.user._id
    });
    await recordActivity(req, { action: 'transfer-created', module: 'transfers', description: `Requested ${quantity} units of ${item.name} from ${source.name} to ${destination.name}.`, relatedRecordId: transfer._id });
    await notifyRoles(['superAdmin'], {
      type: 'transfer', title: 'Stock transfer requested',
      message: `${transfer.referenceNumber} is awaiting dispatch approval.`,
      relatedType: 'StockTransfer', relatedId: transfer._id,
      dedupeKey: `transfer-request:${transfer._id}`
    });
    res.status(201).json(transfer);
  } catch (error) { next(error); }
};

exports.updateStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const transfer = await StockTransfer.findById(req.params.id).session(session);
      if (!transfer) throw Object.assign(new Error('Transfer not found'), { statusCode: 404 });
      const { status } = req.body;
      if (req.user.role === 'warehouseManager') {
        const canSource = canAccess(req.user, transfer.sourceWarehouse);
        const canDestination = canAccess(req.user, transfer.destinationWarehouse);
        const isRequester = transfer.requestedBy.toString() === req.user._id.toString();
        const allowedTransition =
          (status === 'In Transit' && canSource) ||
          (status === 'Completed' && canDestination) ||
          (status === 'Cancelled' && isRequester);
        if (!allowedTransition) {
          throw Object.assign(new Error('Only the source warehouse manager can dispatch, the destination warehouse manager can receive, and the requester can cancel a pending transfer'), { statusCode: 403 });
        }
      }

      const product = await Product.findById(transfer.product).session(session);
      if (!product) throw Object.assign(new Error('Product no longer exists'), { statusCode: 404 });
      if (status === 'Cancelled' && transfer.status === 'Pending') {
        transfer.status = 'Cancelled';
      } else if (status === 'In Transit' && transfer.status === 'Pending') {
        const stock = await Stock.findOne({ product: transfer.product, warehouse: transfer.sourceWarehouse }).session(session);
        if (!stock || stock.quantity < transfer.quantity) throw Object.assign(new Error('Insufficient source stock'), { statusCode: 400 });
        const batches = await consumeEligibleBatches({
          product: transfer.product, warehouse: transfer.sourceWarehouse,
          quantity: transfer.quantity, session
        });
        stock.quantity -= transfer.quantity;
        await stock.save({ session });
        await StockTransaction.create([{
          product: transfer.product, warehouse: transfer.sourceWarehouse,
          transactionType: 'stock-out', quantity: transfer.quantity,
          note: `Transfer ${transfer.referenceNumber} dispatch`, batchReference: batches.map(item => item.batchNumber).join(', '), batchAllocations: batches, performedBy: req.user._id
        }], { session });
        await syncStockAlert({ productId: transfer.product, warehouseId: transfer.sourceWarehouse, quantity: stock.quantity, session });
        transfer.batchAllocations = batches;
        transfer.status = 'In Transit';
        transfer.dispatchedAt = new Date();
      } else if (status === 'Completed' && transfer.status === 'In Transit') {
        const stock = await Stock.findOneAndUpdate(
          { product: transfer.product, warehouse: transfer.destinationWarehouse },
          { $inc: { quantity: transfer.quantity } },
          { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, session }
        );
        for (const batch of transfer.batchAllocations) {
          await addBatch({
            product: transfer.product, warehouse: transfer.destinationWarehouse,
            batchNumber: batch.batchNumber, expiryDate: batch.expiryDate,
            quantity: batch.quantity, createdBy: req.user._id, session
          });
        }
        await StockTransaction.create([{
          product: transfer.product, warehouse: transfer.destinationWarehouse,
          transactionType: 'stock-in', quantity: transfer.quantity,
          note: `Transfer ${transfer.referenceNumber} receipt`, batchReference: transfer.batchAllocations.map(item => item.batchNumber).join(', '), batchAllocations: transfer.batchAllocations, performedBy: req.user._id
        }], { session });
        await syncStockAlert({ productId: transfer.product, warehouseId: transfer.destinationWarehouse, quantity: stock.quantity, session });
        transfer.status = 'Completed';
        transfer.completedAt = new Date();
      } else {
        throw Object.assign(new Error(`Cannot change transfer from ${transfer.status} to ${status}`), { statusCode: 400 });
      }

      transfer.reviewedBy = req.user._id;
      await transfer.save({ session });
      await recordActivity(req, {
        action: `transfer-${status.toLowerCase().replaceAll(' ', '-')}`,
        module: 'transfers',
        description: `Transfer ${transfer.referenceNumber} changed to ${status}.`,
        relatedRecordId: transfer._id,
        session
      });
      const requester = await User.findById(transfer.requestedBy).select('_id').session(session);
      await notifyUsers(requester ? [requester._id] : [], {
        type: 'transfer',
        title: `Transfer ${status.toLowerCase()}`,
        message: `Transfer ${transfer.referenceNumber} is now ${status}.`,
        relatedType: 'StockTransfer',
        relatedId: transfer._id,
        dedupeKey: `transfer:${transfer._id}:${status}`
      }, session);
      updated = transfer;
    });
    res.json(updated);
  } catch (error) { next(error); } finally { await session.endSession(); }
};
