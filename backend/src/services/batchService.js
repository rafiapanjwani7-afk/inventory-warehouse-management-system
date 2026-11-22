
const InventoryBatch = require('../models/InventoryBatch');
const Product = require('../models/Product');

const createError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const validatePositiveInteger = (value, fieldName) => {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw createError(`${fieldName} must be a positive whole number`);
  }
};

const getUtcDate = (value) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw createError('Expiry date is invalid');
  }

  return new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  ));
};

const sameUtcDate = (first, second) =>
  getUtcDate(first).getTime() === getUtcDate(second).getTime();

const applySession = (query, session) =>
  session ? query.session(session) : query;

exports.startOfUtcDay = () => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return today;
};

/**
 * Add stock to an existing batch or create a new batch.
 */
exports.addBatch = async ({
  product,
  warehouse,
  batchNumber,
  expiryDate,
  quantity,
  createdBy,
  session
}) => {
  validatePositiveInteger(quantity, 'Batch quantity');

  const normalizedBatchNumber = String(batchNumber || '').trim();

  if (!normalizedBatchNumber) {
    throw createError('Batch number is required');
  }

  if (!expiryDate) {
    throw createError('Expiry date is required');
  }

  const expiry = getUtcDate(expiryDate);

  if (expiry < exports.startOfUtcDay()) {
    throw createError('Expired batches cannot be received');
  }

  const filter = {
    product,
    warehouse,
    batchNumber: normalizedBatchNumber
  };

  const existingBatch = await applySession(
    InventoryBatch.findOne(filter),
    session
  );

  if (existingBatch) {
    if (!sameUtcDate(existingBatch.expiryDate, expiry)) {
      throw createError(
        'This batch number already exists with a different expiry date'
      );
    }

    existingBatch.quantity += quantity;
    existingBatch.receivedQuantity += quantity;
    existingBatch.availableQuantity += quantity;

    await existingBatch.save(session ? { session } : {});

    return existingBatch;
  }

  const newBatch = new InventoryBatch({
    ...filter,
    expiryDate: expiry,
    quantity,
    receivedQuantity: quantity,
    availableQuantity: quantity,
    createdBy,
    receivedBy: createdBy,
    receivedAt: new Date()
  });

  await newBatch.save(session ? { session } : {});

  return newBatch;
};

/**
 * Consume expiry-tracked inventory using FEFO.
 * FEFO = First Expiry, First Out.
 */
exports.consumeEligibleBatches = async ({
  product,
  warehouse,
  quantity,
  session,
  allocations = null
}) => {
  validatePositiveInteger(quantity, 'Consumption quantity');

  const productQuery = Product.findById(product).select(
    'trackExpiry name'
  );

  const productDocument = await applySession(
    productQuery,
    session
  );

  if (!productDocument) {
    throw createError('Product not found', 404);
  }

  if (!productDocument.trackExpiry) {
    return [];
  }

  const today = exports.startOfUtcDay();

  // Manual batch allocation.
  if (allocations !== null) {
    if (!Array.isArray(allocations) || allocations.length === 0) {
      throw createError('Valid batch allocations are required');
    }

    const normalizedAllocations = [];
    const seenBatches = new Set();

    let allocatedTotal = 0;

    for (const allocation of allocations) {
      const batchNumber = String(
        allocation.batchNumber || ''
      ).trim();

      if (!batchNumber || !allocation.expiryDate) {
        throw createError(
          'Batch number and expiry date are required'
        );
      }

      validatePositiveInteger(
        allocation.quantity,
        'Allocation quantity'
      );

      const expiryDate = getUtcDate(allocation.expiryDate);

      if (expiryDate < today) {
        throw createError(`Batch ${batchNumber} has expired`);
      }

      const allocationKey =
        `${batchNumber}:${expiryDate.getTime()}`;

      if (seenBatches.has(allocationKey)) {
        throw createError(
          `Duplicate allocation for batch ${batchNumber}`
        );
      }

      seenBatches.add(allocationKey);

      allocatedTotal += allocation.quantity;

      normalizedAllocations.push({
        batchNumber,
        expiryDate,
        quantity: allocation.quantity
      });
    }

    if (allocatedTotal !== quantity) {
      throw createError(
        'Total batch allocation must equal the requested quantity'
      );
    }

    const consumed = [];

    for (const allocation of normalizedAllocations) {
      const nextDay = new Date(allocation.expiryDate);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);

      const minimumExpiry =
        allocation.expiryDate > today
          ? allocation.expiryDate
          : today;

      const filter = {
        product,
        warehouse,
        batchNumber: allocation.batchNumber,
        expiryDate: {
          $gte: minimumExpiry,
          $lt: nextDay
        },
        quantity: {
          $gte: allocation.quantity
        },
        availableQuantity: {
          $gte: allocation.quantity
        }
      };

      const batch = await applySession(
        InventoryBatch.findOne(filter),
        session
      );

      if (!batch) {
        throw createError(
          `Eligible batch ${allocation.batchNumber} is no longer available`
        );
      }

      batch.quantity -= allocation.quantity;
      batch.availableQuantity -= allocation.quantity;

      await batch.save(session ? { session } : {});

      consumed.push({
        batchNumber: batch.batchNumber,
        expiryDate: batch.expiryDate,
        quantity: allocation.quantity
      });
    }

    return consumed;
  }

  // Automatic FEFO consumption.
  const batchesQuery = InventoryBatch.find({
    product,
    warehouse,
    quantity: { $gt: 0 },
    availableQuantity: { $gt: 0 },
    expiryDate: { $gte: today }
  }).sort({
    expiryDate: 1,
    createdAt: 1
  });

  const batches = await applySession(
    batchesQuery,
    session
  );

  const eligibleQuantity = batches.reduce(
    (sum, batch) =>
      sum + Math.min(
        batch.quantity,
        batch.availableQuantity
      ),
    0
  );

  if (eligibleQuantity < quantity) {
    throw createError(
      `Insufficient unexpired batch stock for ${productDocument.name}`
    );
  }

  let remaining = quantity;
  const consumed = [];

  for (const batch of batches) {
    if (remaining <= 0) break;

    const available = Math.min(
      batch.quantity,
      batch.availableQuantity
    );

    const taken = Math.min(
      available,
      remaining
    );

    batch.quantity -= taken;
    batch.availableQuantity -= taken;

    await batch.save(session ? { session } : {});

    consumed.push({
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantity: taken
    });

    remaining -= taken;
  }

  if (remaining > 0) {
    throw createError(
      'Unable to consume the requested batch quantity'
    );
  }

  return consumed;
};
