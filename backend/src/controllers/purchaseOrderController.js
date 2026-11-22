
const mongoose = require('mongoose');

const PurchaseOrder = require('../models/PurchaseOrder');
const Product = require('../models/Product');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const InventoryBatch = require('../models/InventoryBatch');

const { syncStockAlert } = require('../services/inventoryAlertService');
const { addBatch, startOfUtcDay } = require('../services/batchService');
const { recordActivity } = require('../services/activityService');

const createError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const isValidId = id => mongoose.Types.ObjectId.isValid(String(id || ''));

const canAccessWarehouse = (req, warehouseId) => {
  if (req.user.role === 'superAdmin') return true;

  return (req.user.assignedWarehouses || []).some(
    id => id.toString() === String(warehouseId)
  );
};

const sameUtcDate = (first, second) => {
  const a = new Date(first);
  const b = new Date(second);

  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return false;
  }

  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
};

const generatePoNumber = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `PO-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;

    if (!(await PurchaseOrder.exists({ poNumber: candidate }))) {
      return candidate;
    }
  }

  throw createError('Could not generate a unique purchase order number', 500);
};

const calculateTotals = (lines, taxRate = 0) => {
  const subtotal = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0
  );

  const roundedSubtotal = Number(subtotal.toFixed(2));
  const tax = Number((roundedSubtotal * taxRate).toFixed(2));

  return {
    subtotal: roundedSubtotal,
    tax,
    total: Number((roundedSubtotal + tax).toFixed(2))
  };
};

// CREATE PURCHASE ORDER
exports.create = async (req, res, next) => {
  try {
    const {
      supplier,
      destinationWarehouse,
      lines,
      taxRate = 0,
      expectedDeliveryDate,
      notes
    } = req.body;

    if (!Array.isArray(lines) || !lines.length) {
      throw createError('At least one purchase order line is required');
    }

    if (!isValidId(supplier)) {
      throw createError('Invalid supplier ID');
    }

    if (!isValidId(destinationWarehouse)) {
      throw createError('Invalid warehouse ID');
    }

    const normalizedTaxRate = Number(taxRate);

    if (
      !Number.isFinite(normalizedTaxRate) ||
      normalizedTaxRate < 0 ||
      normalizedTaxRate > 1
    ) {
      throw createError('taxRate must be between 0 and 1');
    }

    let normalizedExpectedDeliveryDate;

    if (expectedDeliveryDate) {
      normalizedExpectedDeliveryDate = new Date(expectedDeliveryDate);

      if (Number.isNaN(normalizedExpectedDeliveryDate.getTime())) {
        throw createError('Expected delivery date is invalid');
      }

      if (normalizedExpectedDeliveryDate < startOfUtcDay()) {
        throw createError('Expected delivery date cannot be in the past');
      }
    }

    if (!canAccessWarehouse(req, destinationWarehouse)) {
      throw createError('Access denied for this warehouse', 403);
    }

    const [supplierDocument, warehouse] = await Promise.all([
      User.findOne({ _id: supplier, role: 'supplier' }),
      Warehouse.findById(destinationWarehouse)
    ]);

    if (!supplierDocument) {
      throw createError('Supplier not found', 404);
    }

    if (!warehouse) {
      throw createError('Warehouse not found', 404);
    }

    const seenProducts = new Set();
    const normalizedLines = [];

    for (const line of lines) {
      if (!isValidId(line?.product)) {
        throw createError('Invalid product ID');
      }

      const productId = String(line.product);

      if (seenProducts.has(productId)) {
        throw createError(`Duplicate product in purchase order: ${productId}`);
      }

      seenProducts.add(productId);

      const quantity = Number(line.quantity);
      const unitPrice = Number(line.unitPrice ?? 0);

      if (!Number.isSafeInteger(quantity) || quantity <= 0) {
        throw createError('Quantity must be a positive whole number');
      }

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw createError('Unit price must be non-negative');
      }

      const product = await Product.findById(line.product);

      if (!product) {
        throw createError('Product not found', 404);
      }

      if (
        product.supplier &&
        product.supplier.toString() !== supplierDocument._id.toString()
      ) {
        throw createError(
          `Product ${product.name} is assigned to a different supplier`
        );
      }

      normalizedLines.push({
        product: product._id,
        quantity,
        receivedQuantity: 0,
        unitPrice,
        lineTotal: Number((quantity * unitPrice).toFixed(2))
      });
    }

    const totals = calculateTotals(normalizedLines, normalizedTaxRate);
    const poNumber = await generatePoNumber();

    const [purchaseOrder] = await PurchaseOrder.create([{
      poNumber,
      supplier: supplierDocument._id,
      destinationWarehouse: warehouse._id,
      createdBy: req.user._id,
      status: 'Submitted',
      lines: normalizedLines,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
      expectedDeliveryDate: normalizedExpectedDeliveryDate,
      notes: notes || ''
    }]);

    await recordActivity(req, {
      action: 'create-purchase-order',
      module: 'purchase-orders',
      description: `Created purchase order ${poNumber}.`,
      relatedRecordId: purchaseOrder._id
    });

    res.status(201).json(purchaseOrder);
  } catch (error) {
    next(error);
  }
};

// SCOPED FILTER
const scopedFilter = req => {
  const filter = {};

  if (req.user.role === 'warehouseManager') {
    filter.destinationWarehouse = {
      $in: req.user.assignedWarehouses || []
    };
  }

  if (req.user.role === 'supplier') {
    filter.supplier = req.user._id;
  }

  return filter;
};

// LIST PURCHASE ORDERS
exports.list = async (req, res, next) => {
  try {
    if (req.user.role === 'salesRepresentative') {
      throw createError('Access denied', 403);
    }

    const filter = scopedFilter(req);

    if (req.query.status) {
      const allowedStatuses = [
        'Draft',
        'Submitted',
        'Approved',
        'Rejected',
        'PartiallyReceived',
        'Completed',
        'Cancelled'
      ];

      if (!allowedStatuses.includes(req.query.status)) {
        throw createError('Invalid purchase order status');
      }

      filter.status = req.query.status;
    }

    if (req.query.warehouse) {
      if (!isValidId(req.query.warehouse)) {
        throw createError('Invalid warehouse ID');
      }

      if (!canAccessWarehouse(req, req.query.warehouse)) {
        throw createError('Access denied for this warehouse', 403);
      }

      filter.destinationWarehouse = req.query.warehouse;
    }

    const orders = await PurchaseOrder.find(filter)
      .populate('supplier', 'name email')
      .populate('destinationWarehouse', 'name location')
      .populate('createdBy', 'name')
      .populate('lines.product', 'name sku')
      .sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    next(error);
  }
};

// GET PURCHASE ORDER
exports.get = async (req, res, next) => {
  try {
    if (!isValidId(req.params.id)) {
      throw createError('Invalid purchase order ID');
    }

    if (req.user.role === 'salesRepresentative') {
      throw createError('Access denied', 403);
    }

    const order = await PurchaseOrder.findById(req.params.id)
      .populate('supplier', 'name email')
      .populate('destinationWarehouse', 'name location')
      .populate('createdBy', 'name')
      .populate('lines.product', 'name sku');

    if (!order) {
      throw createError('Purchase order not found', 404);
    }

    if (
      req.user.role === 'warehouseManager' &&
      (!order.destinationWarehouse ||
        !canAccessWarehouse(req, order.destinationWarehouse._id))
    ) {
      throw createError('Access denied', 403);
    }

    if (
      req.user.role === 'supplier' &&
      (!order.supplier ||
        order.supplier._id.toString() !== req.user._id.toString())
    ) {
      throw createError('Access denied', 403);
    }

    res.json(order);
  } catch (error) {
    next(error);
  }
};

// APPROVE PURCHASE ORDER
exports.approve = async (req, res, next) => {
  try {
    if (req.user.role !== 'superAdmin') {
      throw createError('Access denied', 403);
    }

    if (!isValidId(req.params.id)) {
      throw createError('Invalid purchase order ID');
    }

    const order = await PurchaseOrder.findOneAndUpdate(
      {
        _id: req.params.id,
        status: 'Submitted'
      },
      {
        $set: {
          status: 'Approved',
          approvedBy: req.user._id,
          approvedAt: new Date()
        }
      },
      { new: true, runValidators: true }
    );

    if (!order) {
      const exists = await PurchaseOrder.exists({ _id: req.params.id });

      throw createError(
        exists
          ? 'Only submitted orders can be approved'
          : 'Purchase order not found',
        exists ? 409 : 404
      );
    }

    await recordActivity(req, {
      action: 'approve-purchase-order',
      module: 'purchase-orders',
      description: `Approved purchase order ${order.poNumber}.`,
      relatedRecordId: order._id
    });

    res.json(order);
  } catch (error) {
    next(error);
  }
};

// REJECT PURCHASE ORDER
exports.reject = async (req, res, next) => {
  try {
    if (req.user.role !== 'superAdmin') {
      throw createError('Access denied', 403);
    }

    if (!isValidId(req.params.id)) {
      throw createError('Invalid purchase order ID');
    }

    const reason = String(req.body.reason || '').trim();

    const order = await PurchaseOrder.findOneAndUpdate(
      {
        _id: req.params.id,
        status: 'Submitted'
      },
      {
        $set: {
          status: 'Rejected',
          rejectedBy: req.user._id,
          rejectedAt: new Date(),
          rejectionReason: reason
        }
      },
      { new: true, runValidators: true }
    );

    if (!order) {
      const exists = await PurchaseOrder.exists({ _id: req.params.id });

      throw createError(
        exists
          ? 'Only submitted orders can be rejected'
          : 'Purchase order not found',
        exists ? 409 : 404
      );
    }

    await recordActivity(req, {
      action: 'reject-purchase-order',
      module: 'purchase-orders',
      description: `Rejected purchase order ${order.poNumber}.`,
      relatedRecordId: order._id
    });

    res.json(order);
  } catch (error) {
    next(error);
  }
};

// RECEIVE PURCHASE ORDER
exports.receive = async (req, res, next) => {
  if (!isValidId(req.params.id)) {
    return next(createError('Invalid purchase order ID'));
  }

  if (!['superAdmin', 'warehouseManager'].includes(req.user.role)) {
    return next(createError('Access denied', 403));
  }

  const { items, note } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return next(createError('Receiving items are required'));
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      // Conditional PO update protects against concurrent receiving.
      const order = await PurchaseOrder.findOneAndUpdate(
        {
          _id: req.params.id,
          status: { $in: ['Approved', 'PartiallyReceived'] }
        },
        {
          $inc: { __v: 1 }
        },
        {
          new: true,
          session
        }
      );

      if (!order) {
        const existingOrder = await PurchaseOrder.findById(req.params.id)
          .session(session);

        if (!existingOrder) {
          throw createError('Purchase order not found', 404);
        }

        throw createError(
          'Purchase order is not available for receiving. Please refresh and retry.',
          409
        );
      }

      if (
        req.user.role === 'warehouseManager' &&
        !canAccessWarehouse(req, order.destinationWarehouse)
      ) {
        throw createError('Access denied for this warehouse', 403);
      }

      const receivedProductIds = new Set();
      const receivingItems = [];

      // Validate all items before updating stock.
      for (const item of items) {
        const productId = String(item?.product || '');

        if (!isValidId(productId)) {
          throw createError('Invalid product ID in receiving items');
        }

        if (receivedProductIds.has(productId)) {
          throw createError(
            'Duplicate products are not allowed in one receiving request'
          );
        }

        receivedProductIds.add(productId);

        const line = order.lines.find(
          poLine => poLine.product.toString() === productId
        );

        if (!line) {
          throw createError('Product is not part of this purchase order');
        }

        const quantity = Number(item.quantity);

        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          throw createError('Quantity must be a positive whole number');
        }

        const remaining = line.quantity - line.receivedQuantity;

        if (quantity > remaining) {
          throw createError('Cannot receive more than remaining quantity');
        }

        const productDocument = await Product.findById(line.product)
          .select('name trackExpiry')
          .session(session);

        if (!productDocument) {
          throw createError('Product not found', 404);
        }

        let batchNumber = '';
        let expiryDate = null;

        if (productDocument.trackExpiry) {
          batchNumber = String(item.batchNumber || '').trim();

          if (!batchNumber) {
            throw createError(
              `Batch number is required for ${productDocument.name}`
            );
          }

          if (!item.expiryDate) {
            throw createError(
              `Expiry date is required for ${productDocument.name}`
            );
          }

          const parsedExpiry = new Date(item.expiryDate);

          if (
            Number.isNaN(parsedExpiry.getTime()) ||
            parsedExpiry < startOfUtcDay()
          ) {
            throw createError(
              `A valid expiry date of today or later is required for ${productDocument.name}`
            );
          }

          expiryDate = new Date(Date.UTC(
            parsedExpiry.getUTCFullYear(),
            parsedExpiry.getUTCMonth(),
            parsedExpiry.getUTCDate()
          ));

          const existingBatch = await InventoryBatch.findOne({
            product: line.product,
            warehouse: order.destinationWarehouse,
            batchNumber
          }).session(session);

          if (
            existingBatch &&
            !sameUtcDate(existingBatch.expiryDate, expiryDate)
          ) {
            throw createError(
              `Batch ${batchNumber} already exists with a different expiry date`
            );
          }
        }

        receivingItems.push({
          line,
          quantity,
          productDocument,
          batchNumber,
          expiryDate
        });
      }

      // Apply receiving to each validated PO line.
      for (const {
        line,
        quantity,
        productDocument,
        batchNumber,
        expiryDate
      } of receivingItems) {
        const previousReceivedQuantity = line.receivedQuantity;

        const updateResult = await PurchaseOrder.updateOne(
          {
            _id: order._id,
            $expr: {
              $anyElementTrue: [{
                $map: {
                  input: '$lines',
                  as: 'poLine',
                  in: {
                    $and: [
                      { $eq: ['$$poLine.product', line.product] },
                      {
                        $eq: [
                          '$$poLine.receivedQuantity',
                          previousReceivedQuantity
                        ]
                      },
                      {
                        $lte: [
                          {
                            $add: [
                              '$$poLine.receivedQuantity',
                              quantity
                            ]
                          },
                          '$$poLine.quantity'
                        ]
                      }
                    ]
                  }
                }
              }]
            }
          },
          {
            $inc: {
              'lines.$[poLine].receivedQuantity': quantity
            }
          },
          {
            session,
            arrayFilters: [{
              'poLine.product': line.product,
              'poLine.receivedQuantity': previousReceivedQuantity
            }]
          }
        );

        if (!updateResult.modifiedCount) {
          throw createError(
            'Purchase order was modified by another request. Please retry.',
            409
          );
        }

        line.receivedQuantity += quantity;

        if (productDocument.trackExpiry) {
          await addBatch({
            product: line.product,
            warehouse: order.destinationWarehouse,
            batchNumber,
            expiryDate,
            quantity,
            createdBy: req.user._id,
            session
          });
        }

        const stock = await Stock.findOneAndUpdate(
          {
            product: line.product,
            warehouse: order.destinationWarehouse
          },
          {
            $inc: { quantity }
          },
          {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
            session
          }
        );

        await StockTransaction.create([{
          product: line.product,
          warehouse: order.destinationWarehouse,
          transactionType: 'stock-in',
          quantity,
          note: note || `Purchase order ${order.poNumber}`,
          batchReference: batchNumber,
          batchAllocations: productDocument.trackExpiry
            ? [{
                batchNumber,
                expiryDate,
                quantity
              }]
            : [],
          performedBy: req.user._id
        }], { session });

        await syncStockAlert({
          productId: line.product,
          warehouseId: order.destinationWarehouse,
          quantity: stock.quantity,
          session
        });
      }

      order.receivingHistory.push({
        receivedAt: new Date(),
        receivedBy: req.user._id,
        note: String(note || '').trim(),
        items: receivingItems.map(({
          line,
          quantity,
          batchNumber,
          expiryDate
        }) => ({
          product: line.product,
          quantity,
          batchNumber,
          expiryDate: expiryDate || undefined
        }))
      });

      const allReceived = order.lines.every(
        line => line.receivedQuantity >= line.quantity
      );

      order.status = allReceived ? 'Completed' : 'PartiallyReceived';

      await order.save({ session });

      await recordActivity(req, {
        action: 'receive-purchase-order',
        module: 'purchase-orders',
        description: `Received stock for purchase order ${order.poNumber}.`,
        relatedRecordId: order._id,
        session
      });
    });

    const updated = await PurchaseOrder.findById(req.params.id)
      .populate('supplier', 'name email')
      .populate('destinationWarehouse', 'name location')
      .populate('lines.product', 'name sku');

    res.json(updated);
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};
