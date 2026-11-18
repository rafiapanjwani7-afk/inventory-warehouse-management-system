const mongoose = require('mongoose');
const SupplyRequest = require('../models/SupplyRequest');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const imagekit = require('../config/imagekit');

exports.create = async (req, res, next) => {
  try {
    const { product, warehouse, quantity } = req.body;
    if (!product || !warehouse || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) return res.status(400).json({ message: 'Valid product, warehouse, and quantity are required' });
    const request = await SupplyRequest.create({ supplier: req.user._id, product, warehouse, quantity: Number(quantity) });
    res.status(201).json(request);
  } catch (error) { next(error); }
};

exports.list = async (req, res, next) => {
  try {
    const filter = req.user.role === 'supplier' ? { supplier: req.user._id } : {};
    res.json(await SupplyRequest.find(filter).populate('supplier', 'name email image').populate('product', 'name sku').populate('warehouse', 'name location').populate('reviewedBy', 'name').sort({ createdAt: -1 }));
  } catch (error) { next(error); }
};

exports.updateStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const { status } = req.body;
      if (!['Approved', 'Rejected'].includes(status)) throw Object.assign(new Error('Status must be Approved or Rejected'), { statusCode: 400 });
      const request = await SupplyRequest.findById(req.params.id).session(session);
      if (!request) throw Object.assign(new Error('Supply request not found'), { statusCode: 404 });
      if (request.status !== 'Pending') throw Object.assign(new Error('Request has already been reviewed'), { statusCode: 400 });
      request.status = status;
      request.reviewedBy = req.user._id;
      await request.save({ session });
      if (status === 'Approved') {
        await Stock.findOneAndUpdate({ product: request.product, warehouse: request.warehouse }, { $inc: { quantity: request.quantity } }, { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true, session });
        await StockTransaction.create([{ product: request.product, warehouse: request.warehouse, transactionType: 'stock-in', quantity: request.quantity, note: 'Approved supplier supply request', performedBy: req.user._id }], { session });
      }
      res.json(request);
    });
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.uploadAuth = (req, res) => {
  try { res.json(imagekit.getAuthenticationParameters()); } catch (error) { res.status(500).json({ message: 'ImageKit is not configured' }); }
};
