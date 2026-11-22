const mongoose = require('mongoose');
const StockAudit = require('../models/StockAudit');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const { syncStockAlert } = require('../services/inventoryAlertService');
const { recordActivity } = require('../services/activityService');

const canAccess = (user, warehouseId) => user.role === 'superAdmin' || (user.assignedWarehouses || []).some(id => id.toString() === warehouseId.toString());
const populateAudit = query => query.populate('warehouse', 'name location').populate('createdBy countedBy approvedBy', 'name').populate('lines.product', 'name sku imageUrl');

exports.list = async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'warehouseManager') filter.warehouse = { $in: req.user.assignedWarehouses };
    if (req.query.status) filter.status = req.query.status;
    res.json(await populateAudit(StockAudit.find(filter).sort({ createdAt: -1 }).limit(200)));
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const { warehouse, notes = '', productIds } = req.body;
    if (!warehouse || !canAccess(req.user, warehouse)) return res.status(403).json({ message: 'Access denied for this warehouse' });
    const warehouseDoc = await Warehouse.findById(warehouse);
    if (!warehouseDoc) return res.status(404).json({ message: 'Warehouse not found' });
    const stockFilter = { warehouse };
    if (Array.isArray(productIds) && productIds.length) stockFilter.product = { $in: productIds };
    const stockRows = await Stock.find(stockFilter).populate('product', 'name sku');
    const lines = stockRows.filter(row => row.product).map(row => ({ product: row.product._id, systemQuantity: row.quantity }));
    const known = new Set(lines.map(line => line.product.toString()));
    if (Array.isArray(productIds)) {
      const missing = await Product.find({ _id: { $in: productIds.filter(id => !known.has(String(id))) } }).select('_id');
      missing.forEach(item => lines.push({ product: item._id, systemQuantity: 0 }));
    }
    if (!lines.length) return res.status(400).json({ message: 'No products found for this warehouse. Select products with inventory first.' });
    const audit = await StockAudit.create({
      auditNumber: `AUD-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      warehouse, createdBy: req.user._id, notes, lines
    });
    await recordActivity(req, { action: 'create-stock-audit', module: 'inventory-audits', description: `Created ${audit.auditNumber} with ${lines.length} product lines.`, relatedRecordId: audit._id });
    res.status(201).json(await populateAudit(StockAudit.findById(audit._id)));
  } catch (error) { next(error); }
};

exports.updateCounts = async (req, res, next) => {
  try {
    const audit = await StockAudit.findById(req.params.id);
    if (!audit) return res.status(404).json({ message: 'Stock audit not found' });
    if (!canAccess(req.user, audit.warehouse)) return res.status(403).json({ message: 'Access denied' });
    if (audit.status !== 'Counting') return res.status(400).json({ message: 'Counts can only be edited while the audit is in Counting status' });
    if (!Array.isArray(req.body.lines) || !req.body.lines.length) return res.status(400).json({ message: 'Count lines are required' });
    const submitted = new Map(req.body.lines.map(line => [String(line.product), line]));
    for (const line of audit.lines) {
      if (!submitted.has(line.product.toString())) continue;
      const input = submitted.get(line.product.toString());
      const count = Number(input.countedQuantity);
      if (!Number.isInteger(count) || count < 0) return res.status(400).json({ message: 'Counted quantity must be a non-negative whole number' });
      line.countedQuantity = count;
      line.note = String(input.note || '').slice(0, 300);
    }
    audit.countedBy = req.user._id;
    await audit.save();
    res.json(await populateAudit(StockAudit.findById(audit._id)));
  } catch (error) { next(error); }
};

exports.submit = async (req, res, next) => {
  try {
    const audit = await StockAudit.findById(req.params.id);
    if (!audit) return res.status(404).json({ message: 'Stock audit not found' });
    if (!canAccess(req.user, audit.warehouse)) return res.status(403).json({ message: 'Access denied' });
    if (audit.status !== 'Counting') return res.status(400).json({ message: 'Only a Counting audit can be submitted' });
    if (!audit.lines.length || audit.lines.some(line => line.countedQuantity === undefined || line.countedQuantity === null)) {
      return res.status(400).json({ message: 'Enter a counted quantity for every audit line before submitting' });
    }
    audit.status = 'Submitted'; audit.countedBy = req.user._id; audit.submittedAt = new Date();
    await audit.save();
    await recordActivity(req, { action: 'submit-stock-audit', module: 'inventory-audits', description: `Submitted ${audit.auditNumber} for approval.`, relatedRecordId: audit._id });
    res.json(await populateAudit(StockAudit.findById(audit._id)));
  } catch (error) { next(error); }
};

exports.approve = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    if (req.user.role !== 'superAdmin') return res.status(403).json({ message: 'Only Super Admin can approve stock audits' });
    await session.withTransaction(async () => {
      const audit = await StockAudit.findById(req.params.id).session(session);
      if (!audit) throw Object.assign(new Error('Stock audit not found'), { statusCode: 404 });
      if (audit.status !== 'Submitted') throw Object.assign(new Error('Only submitted audits can be approved'), { statusCode: 400 });
      for (const line of audit.lines) {
        const current = await Stock.findOne({ product: line.product, warehouse: audit.warehouse }).session(session);
        const currentQuantity = current?.quantity || 0;
        if (currentQuantity !== line.systemQuantity) {
          throw Object.assign(new Error('Inventory changed after this audit snapshot. Create a fresh audit or reconcile the count before approval.'), { statusCode: 409 });
        }
        const delta = line.countedQuantity - currentQuantity;
        if (delta === 0) continue;
        if (delta > 0) {
          await Stock.findOneAndUpdate({ product: line.product, warehouse: audit.warehouse }, { $inc: { quantity: delta } }, { new: true, upsert: true, setDefaultsOnInsert: true, session });
        } else {
          const result = await Stock.updateOne({ product: line.product, warehouse: audit.warehouse, quantity: { $gte: Math.abs(delta) } }, { $inc: { quantity: delta } }, { session });
          if (!result.modifiedCount) throw Object.assign(new Error('Stock changed while approving the audit. Reconcile the count and try again.'), { statusCode: 409 });
        }
        await StockTransaction.create([{
          product: line.product, warehouse: audit.warehouse,
          transactionType: delta > 0 ? 'stock-in' : 'stock-out', quantity: Math.abs(delta),
          note: `Cycle count adjustment · ${audit.auditNumber}`, performedBy: req.user._id
        }], { session });
        await syncStockAlert({ productId: line.product, warehouseId: audit.warehouse, quantity: line.countedQuantity, session });
      }
      audit.status = 'Approved'; audit.approvedBy = req.user._id; audit.approvedAt = new Date();
      await audit.save({ session });
      await recordActivity(req, { action: 'approve-stock-audit', module: 'inventory-audits', description: `Approved ${audit.auditNumber}; stock adjustments posted.`, relatedRecordId: audit._id, session });
    });
    res.json(await populateAudit(StockAudit.findById(req.params.id)));
  } catch (error) { next(error); } finally { await session.endSession(); }
};
