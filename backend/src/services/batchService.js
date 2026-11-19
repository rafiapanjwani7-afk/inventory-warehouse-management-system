const InventoryBatch = require('../models/InventoryBatch');

exports.startOfUtcDay = () => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return today;
};

exports.addBatch = async ({ product, warehouse, batchNumber, expiryDate, quantity, createdBy, session }) => {
  const normalizedBatchNumber = String(batchNumber || '').trim();
  if (!normalizedBatchNumber || !expiryDate) throw Object.assign(new Error('Batch number and expiry date are required for expiry-tracked products'), { statusCode: 400 });
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) throw Object.assign(new Error('Expiry date is invalid'), { statusCode: 400 });
  const today = exports.startOfUtcDay();
  if (expiry < today) throw Object.assign(new Error('Expired batches cannot be received'), { statusCode: 400 });
  return InventoryBatch.findOneAndUpdate(
    { product, warehouse, batchNumber: normalizedBatchNumber },
    {
      $inc: { quantity, receivedQuantity: quantity, availableQuantity: quantity },
      $setOnInsert: {
        expiryDate: expiry,
        createdBy,
        receivedBy: createdBy,
        receivedAt: new Date()
      }
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true, ...(session ? { session } : {}) }
  );
};

exports.consumeEligibleBatches = async ({ product, warehouse, quantity, session, allocations = null }) => {
  const Product = require('../models/Product');
  const productDocument = await Product.findById(product).select('trackExpiry name').session(session || null);
  if (!productDocument?.trackExpiry) return [];

  if (allocations) {
    for (const allocation of allocations) {
      const batch = await InventoryBatch.findOne({
        product, warehouse,
        batchNumber: allocation.batchNumber,
        expiryDate: allocation.expiryDate,
        quantity: { $gte: allocation.quantity }
      }).session(session || null);
      if (!batch) throw Object.assign(new Error(`Eligible batch ${allocation.batchNumber} is no longer available`), { statusCode: 400 });
      batch.quantity -= allocation.quantity;
      batch.availableQuantity = Math.max(0, batch.availableQuantity - allocation.quantity);
      await batch.save(session ? { session } : {});
    }
    return allocations;
  }

  let remaining = quantity;
  const today = exports.startOfUtcDay();
  const batches = await InventoryBatch.find({
    product, warehouse,
    quantity: { $gt: 0 },
    expiryDate: { $gte: today }
  }).sort({ expiryDate: 1, createdAt: 1 }).session(session || null);
  const eligibleQuantity = batches.reduce((sum, batch) => sum + batch.quantity, 0);
  if (eligibleQuantity < quantity) throw Object.assign(new Error(`Insufficient unexpired batch stock for ${productDocument.name}`), { statusCode: 400 });

  const consumed = [];
  for (const batch of batches) {
    if (!remaining) break;
    const taken = Math.min(batch.quantity, remaining);
    batch.quantity -= taken;
    batch.availableQuantity = Math.max(0, batch.availableQuantity - taken);
    await batch.save(session ? { session } : {});
    consumed.push({ batchNumber: batch.batchNumber, expiryDate: batch.expiryDate, quantity: taken });
    remaining -= taken;
  }
  return consumed;
};
