const mongoose = require('mongoose');
const SupplyRequest = require('../models/SupplyRequest');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const InventoryBatch = require('../models/InventoryBatch');
const imagekit = require('../config/imagekit');
const { startOfUtcDay } = require('../services/batchService');
const { syncStockAlert } = require('../services/inventoryAlertService');
const { recordActivity } = require('../services/activityService');
const { notifyRoles, notifyUsers, notifyWarehouseStakeholders } = require('../services/notificationService');

const requestStatuses = ['Pending', 'Approved', 'Rejected', 'In Transit', 'Received', 'Completed', 'Cancelled'];
const failure = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const cleanText = value => typeof value === 'string' ? value.trim() : '';

const validateRequestPayload = async (body, supplierId, session, excludeRequestId = null) => {
  const productId = cleanText(body.product);
  const proposal = body.proposedProduct && typeof body.proposedProduct === 'object'
    ? body.proposedProduct : null;
  if (Boolean(productId) === Boolean(proposal)) {
    throw failure('Select an existing product or submit a proposed product, not both');
  }

  const warehouseId = cleanText(body.warehouse);
  if (!mongoose.Types.ObjectId.isValid(warehouseId)) throw failure('Select a valid warehouse');
  const warehouse = await Warehouse.findById(warehouseId).session(session || null);
  if (!warehouse) throw failure('Warehouse not found', 404);

  const quantity = Number(body.quantity);
  const unitPrice = Number(body.unitPrice);
  if (!Number.isInteger(quantity) || quantity <= 0) throw failure('Quantity must be a whole number greater than zero');
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw failure('Proposed unit price must be greater than zero');

  const expectedDeliveryDate = new Date(body.expectedDeliveryDate);
  if (!body.expectedDeliveryDate || Number.isNaN(expectedDeliveryDate.getTime())
    || expectedDeliveryDate < startOfUtcDay()) {
    throw failure('Choose a valid expected delivery date of today or later');
  }
  const notes = cleanText(body.notes);
  if (notes.length > 1000) throw failure('Notes must be 1000 characters or fewer');

  let product = null;
  let proposedProduct = null;
  if (productId) {
    if (!mongoose.Types.ObjectId.isValid(productId)) throw failure('Select a valid product');
    product = await Product.findById(productId).select('name sku category price trackExpiry supplier').session(session || null);
    if (!product) throw failure('Product not found', 404);
    if (product.supplier && product.supplier.toString() !== supplierId.toString()) {
      throw failure('You can only request products associated with your supplier account', 403);
    }
  } else {
    const name = cleanText(proposal.name);
    const category = cleanText(proposal.category);
    const description = cleanText(proposal.description);
    if (!name || name.length > 120 || !category || category.length > 80 || description.length > 2000) {
      throw failure('Proposed product name and category are required; description must be 2000 characters or fewer');
    }
    proposedProduct = { name, category, description };
  }

  let batchNumber = '';
  let expiryDate = null;
  if (product?.trackExpiry) {
    batchNumber = cleanText(body.batchNumber);
    expiryDate = new Date(body.expiryDate);
    if (!batchNumber || batchNumber.length > 100 || !body.expiryDate
      || Number.isNaN(expiryDate.getTime()) || expiryDate < startOfUtcDay()) {
      throw failure('A valid batch number and expiry date of today or later are required for this product');
    }
    const duplicateFilter = {
      product: product._id, warehouse: warehouse._id,
      $or: [{ batchNumber }, { 'dispatch.batchNumber': batchNumber }],
      status: { $in: ['Pending', 'Approved', 'In Transit'] }
    };
    if (excludeRequestId) duplicateFilter._id = { $ne: excludeRequestId };
    const [existingBatch, existingRequest] = await Promise.all([
      InventoryBatch.exists({ product: product._id, warehouse: warehouse._id, batchNumber }).session(session || null),
      SupplyRequest.exists(duplicateFilter).session(session || null)
    ]);
    if (existingBatch || existingRequest) {
      throw failure('This batch number is already recorded or requested for this product and warehouse', 409);
    }
  }

  return {
    product: product?._id || null,
    proposedProduct,
    warehouse: warehouse._id,
    quantity,
    unitPrice,
    expectedDeliveryDate,
    notes,
    batchNumber,
    expiryDate
  };
};

const populateRequest = query => query
  .populate('supplier', 'name email phone image companyName')
  .populate('product', 'name sku category price trackExpiry imageUrl image')
  .populate('warehouse', 'name location')
  .populate('reviewedBy', 'name')
  .populate('receipt.receivedBy', 'name');

const serializeRequest = request => {
  const result = request.toObject();
  if (result.status === 'Approved' && !result.workflowVersion) {
    result.status = 'Completed';
    result.legacyReceipt = true;
  }
  return result;
};

const visibleRequestQuery = (id, user) => {
  const filter = { _id: id };
  if (user.role === 'supplier') filter.supplier = user._id;
  if (user.role === 'warehouseManager') filter.warehouse = { $in: user.assignedWarehouses || [] };
  return filter;
};

exports.create = async (req, res, next) => {
  const session = await mongoose.startSession();
  let createdRequest;
  try {
    await session.withTransaction(async () => {
      const values = await validateRequestPayload(req.body, req.user._id, session);
      const [request] = await SupplyRequest.create([{
        ...values, supplier: req.user._id, workflowVersion: 2
      }], { session });
      const productName = values.product
        ? (await Product.findById(values.product).select('name').session(session))?.name || 'product'
        : values.proposedProduct.name;
      await recordActivity(req, {
        action: 'supply-request-created', module: 'suppliers',
        description: `Submitted a supply request for ${productName}.`,
        relatedRecordId: request._id, session
      });
      await notifyRoles(['superAdmin'], {
        type: 'supply-request', title: 'New supplier request',
        message: `A supply request for ${productName} is awaiting review.`,
        relatedType: 'SupplyRequest', relatedId: request._id,
        dedupeKey: `supply-request:${request._id}`
      }, session);
      createdRequest = request;
    });
    res.status(201).json(createdRequest);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.list = async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'supplier') filter.supplier = req.user._id;
    if (req.user.role === 'warehouseManager') filter.warehouse = { $in: req.user.assignedWarehouses || [] };
    if (req.query.status && req.query.status !== 'all') {
      if (!requestStatuses.includes(req.query.status)) return res.status(400).json({ message: 'Invalid supply request status' });
      filter.status = req.query.status;
    }
    const requests = await populateRequest(SupplyRequest.find(filter)).sort({ createdAt: -1 });
    res.json(requests.map(serializeRequest));
  } catch (error) { next(error); }
};

exports.get = async (req, res, next) => {
  try {
    const request = await populateRequest(SupplyRequest.findOne(visibleRequestQuery(req.params.id, req.user)));
    if (!request) return res.status(404).json({ message: 'Supply request not found' });
    res.json(serializeRequest(request));
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedRequest;
  try {
    await session.withTransaction(async () => {
      const values = await validateRequestPayload(req.body, req.user._id, session, req.params.id);
      const request = await SupplyRequest.findOneAndUpdate(
        { _id: req.params.id, supplier: req.user._id, status: 'Pending' },
        { $set: { ...values, workflowVersion: 2 } },
        { new: true, runValidators: true, session }
      );
      if (!request) {
        const ownedRequest = await SupplyRequest.exists({ _id: req.params.id, supplier: req.user._id }).session(session);
        throw failure(ownedRequest ? 'Only pending requests can be edited' : 'Supply request not found', ownedRequest ? 400 : 404);
      }
      const productName = values.product
        ? (await Product.findById(values.product).select('name').session(session))?.name || 'product'
        : values.proposedProduct.name;
      await recordActivity(req, {
        action: 'supply-request-updated', module: 'suppliers',
        description: `Updated a pending supply request for ${productName}.`,
        relatedRecordId: request._id, session
      });
      await notifyRoles(['superAdmin'], {
        type: 'supply-request', title: 'Supplier request updated',
        message: `A pending supply request for ${productName} was updated.`,
        relatedType: 'SupplyRequest', relatedId: request._id,
        dedupeKey: `supply-request-updated:${request._id}:${request.updatedAt.getTime()}`
      }, session);
      updatedRequest = request;
    });
    res.json(updatedRequest);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.cancel = async (req, res, next) => {
  const session = await mongoose.startSession();
  let cancelledRequest;
  try {
    const reason = cleanText(req.body?.reason);
    if (reason.length > 1000) return res.status(400).json({ message: 'Cancellation reason must be 1000 characters or fewer' });
    await session.withTransaction(async () => {
      const request = await SupplyRequest.findOneAndUpdate(
        { _id: req.params.id, supplier: req.user._id, status: 'Pending' },
        { $set: { status: 'Cancelled', cancelledAt: new Date(), cancelledBy: req.user._id, cancelReason: reason } },
        { new: true, runValidators: true, session }
      );
      if (!request) {
        const ownedRequest = await SupplyRequest.exists({ _id: req.params.id, supplier: req.user._id }).session(session);
        throw failure(ownedRequest ? 'Only pending requests can be cancelled' : 'Supply request not found', ownedRequest ? 400 : 404);
      }
      await recordActivity(req, {
        action: 'supply-request-cancelled', module: 'suppliers',
        description: `Cancelled pending supply request ${request._id}.`,
        relatedRecordId: request._id, session
      });
      await notifyRoles(['superAdmin'], {
        type: 'supply-request', title: 'Supplier request cancelled',
        message: `A pending supply request was cancelled.`,
        relatedType: 'SupplyRequest', relatedId: request._id,
        dedupeKey: `supply-request-cancelled:${request._id}`
      }, session);
      cancelledRequest = request;
    });
    res.json(cancelledRequest);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.updateStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedRequest;
  try {
    await session.withTransaction(async () => {
      const { status } = req.body;
      const adminRemarks = cleanText(req.body.adminRemarks);
      if (!['Approved', 'Rejected'].includes(status)) throw failure('Status must be Approved or Rejected');
      if (adminRemarks.length > 2000) throw failure('Admin remarks must be 2000 characters or fewer');
      const request = await SupplyRequest.findById(req.params.id).session(session);
      if (!request) throw failure('Supply request not found', 404);
      if (request.status !== 'Pending') throw failure('Only pending requests can be reviewed');

      let product = request.product
        ? await Product.findById(request.product).session(session)
        : null;
      if (status === 'Approved' && !product && request.proposedProduct?.name) {
        const [createdProduct] = await Product.create([{
          name: request.proposedProduct.name,
          description: request.proposedProduct.description || '',
          sku: `SUP-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
          category: request.proposedProduct.category,
          price: request.unitPrice,
          supplier: request.supplier,
          createdBy: req.user._id
        }], { session });
        product = createdProduct;
        request.product = product._id;
      }
      if (status === 'Approved' && !product) throw failure('The requested product is no longer available', 404);
      if (status === 'Approved' && product.trackExpiry && request.expiryDate < startOfUtcDay()) {
        throw failure('This request has an expired batch date and cannot be approved');
      }

      const productName = product?.name || request.proposedProduct?.name || 'proposed product';
      request.status = status;
      request.workflowVersion = 2;
      request.reviewedBy = req.user._id;
      request.adminRemarks = adminRemarks;
      await request.save({ session });
      await recordActivity(req, {
        action: `supply-request-${status.toLowerCase()}`, module: 'suppliers',
        description: `${status} supply request for ${productName}.`,
        relatedRecordId: request._id, session
      });
      await notifyUsers([request.supplier], {
        type: 'supply-request', title: `Supply request ${status.toLowerCase()}`,
        message: status === 'Approved'
          ? `Your request for ${productName} was approved. You can now submit dispatch details.`
          : `Your request for ${productName} was rejected.${adminRemarks ? ` Admin remarks: ${adminRemarks}` : ''}`,
        relatedType: 'SupplyRequest', relatedId: request._id,
        dedupeKey: `supply-request-status:${request._id}:${status}`
      }, session);
      if (status === 'Approved') {
        await notifyWarehouseStakeholders(request.warehouse, {
          type: 'supply-request', title: 'Supplier request approved',
          message: `${productName} is awaiting supplier dispatch.`,
          relatedType: 'SupplyRequest', relatedId: request._id,
          dedupeKey: `supply-request-approved:${request._id}`
        }, session);
      }
      updatedRequest = request;
    });
    res.json(updatedRequest);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.dispatch = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedRequest;
  try {
    const dispatchDate = new Date(req.body.dispatchDate);
    const quantity = Number(req.body.dispatchQuantity);
    const carrier = cleanText(req.body.carrier);
    const trackingNumber = cleanText(req.body.trackingNumber);
    const batchNumber = cleanText(req.body.batchNumber);
    const expiryDate = req.body.expiryDate ? new Date(req.body.expiryDate) : null;
    const notes = cleanText(req.body.deliveryNotes);
    if (!req.body.dispatchDate || Number.isNaN(dispatchDate.getTime()) || dispatchDate > new Date()) {
      throw failure('Choose a valid dispatch date that is not in the future');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) throw failure('Dispatch quantity must be a whole number greater than zero');
    if (!carrier || carrier.length > 120) throw failure('Courier or transport company is required');
    if (!trackingNumber || trackingNumber.length > 120) throw failure('Tracking number is required');
    if (batchNumber.length > 100) throw failure('Batch number must be 100 characters or fewer');
    if (Boolean(batchNumber) !== Boolean(expiryDate)) throw failure('Provide both a batch number and expiry date, or leave both blank');
    if (expiryDate && (Number.isNaN(expiryDate.getTime()) || expiryDate < startOfUtcDay())) {
      throw failure('Choose a valid expiry date of today or later');
    }
    if (notes.length > 1000) throw failure('Delivery notes must be 1000 characters or fewer');

    await session.withTransaction(async () => {
      const request = await SupplyRequest.findOne({
        _id: req.params.id, supplier: req.user._id
      }).session(session);
      if (!request) throw failure('Supply request not found', 404);
      if (request.status !== 'Approved') throw failure('Only approved requests can be dispatched');
      if (request.workflowVersion !== 2) throw failure('This request was approved under the previous inventory workflow and cannot be dispatched again');
      if (quantity > request.quantity) throw failure('Dispatch quantity cannot exceed the approved request quantity');
      const product = await Product.findById(request.product).select('name trackExpiry').session(session);
      if (!product) throw failure('The requested product is no longer available', 404);
      if (product.trackExpiry && (!batchNumber || !expiryDate)) {
        throw failure('A batch number and expiry date are required for this tracked product');
      }
      if (product.trackExpiry && expiryDate) {
        const duplicateBatch = await InventoryBatch.exists({
          product: product._id, warehouse: request.warehouse, batchNumber
        }).session(session);
        const duplicateRequest = await SupplyRequest.exists({
          _id: { $ne: request._id },
          product: product._id,
          warehouse: request.warehouse,
          $or: [{ batchNumber }, { 'dispatch.batchNumber': batchNumber }],
          status: { $in: ['Pending', 'Approved', 'In Transit'] }
        }).session(session);
        if (duplicateBatch || duplicateRequest) {
          throw failure('This batch number is already recorded or requested for this product and warehouse', 409);
        }
      }
      request.dispatch = { date: dispatchDate, quantity, carrier, trackingNumber, batchNumber, expiryDate, notes };
      request.status = 'In Transit';
      await request.save({ session });
      await recordActivity(req, {
        action: 'supply-request-dispatched', module: 'suppliers',
        description: `Dispatched ${quantity} ${product.name} units on ${dispatchDate.toISOString().slice(0, 10)} via ${carrier} (tracking ${trackingNumber}) for supply request ${request._id}${batchNumber ? `, batch ${batchNumber} expiring ${expiryDate.toISOString().slice(0, 10)}` : ''}${notes ? `; notes: ${notes}` : ''}.`,
        relatedRecordId: request._id, session
      });
      await notifyWarehouseStakeholders(request.warehouse, {
        type: 'supply-request', title: 'Supplier shipment in transit',
        message: `${quantity} ${product.name} units are on their way via ${carrier}. Tracking: ${trackingNumber}.`,
        relatedType: 'SupplyRequest', relatedId: request._id,
        dedupeKey: `supply-request-dispatched:${request._id}`
      }, session);
      updatedRequest = request;
    });
    res.json(updatedRequest);
  } catch (error) { next(error); } finally { await session.endSession(); }
};

exports.receive = async (req, res, next) => {
  const session = await mongoose.startSession();
  let updatedRequest;
  try {
    const quantity = Number(req.body.receivedQuantity);
    const notes = cleanText(req.body.receiptNotes);
    if (!Number.isInteger(quantity) || quantity <= 0) throw failure('Verified received quantity must be a whole number greater than zero');
    if (notes.length > 1000) throw failure('Receipt notes must be 1000 characters or fewer');

    await session.withTransaction(async () => {
      const request = await SupplyRequest.findOne(
        visibleRequestQuery(req.params.id, req.user)
      ).session(session);
      if (!request) throw failure('Supply request not found in your assigned warehouses', 404);
      if (request.status !== 'In Transit') throw failure('Only in-transit deliveries can be received');
      if (request.workflowVersion !== 2) throw failure('This request does not use the verified-receipt workflow');
      const product = await Product.findById(request.product).session(session);
      if (!product) throw failure('The requested product is no longer available', 404);
      const batchNumber = request.dispatch?.batchNumber || request.batchNumber;
      const expiryDate = request.dispatch?.expiryDate || request.expiryDate;

      const batchAllocations = [];
      if (product.trackExpiry) {
        if (!batchNumber || !expiryDate) {
          throw failure('The tracked product delivery is missing its batch number or expiry date');
        }
        if (expiryDate < startOfUtcDay()) throw failure('Expired batches cannot be received');
        await InventoryBatch.create([{
          product: product._id,
          warehouse: request.warehouse,
          batchNumber,
          expiryDate,
          quantity,
          receivedQuantity: quantity,
          availableQuantity: quantity,
          note: `Supplier request ${request._id}`,
          receivedBy: req.user._id,
          receivedAt: new Date(),
          createdBy: req.user._id
        }], { session });
        batchAllocations.push({ batchNumber, expiryDate, quantity });
      }

      const stock = await Stock.findOneAndUpdate(
        { product: product._id, warehouse: request.warehouse },
        { $inc: { quantity } },
        { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true, session }
      );
      await StockTransaction.create([{
        product: product._id,
        warehouse: request.warehouse,
        transactionType: 'stock-in',
        quantity,
        note: `Verified supplier receipt for request ${request._id}`,
        batchReference: product.trackExpiry ? batchNumber : '',
        batchAllocations,
        relatedSupplyRequest: request._id,
        performedBy: req.user._id
      }], { session });
      await syncStockAlert({
        productId: product._id, warehouseId: request.warehouse,
        quantity: stock.quantity, session
      });

      request.receipt = { quantity, receivedAt: new Date(), receivedBy: req.user._id, notes };
      request.status = 'Received';
      await request.save({ session });
      await recordActivity(req, {
        action: 'supply-delivery-received', module: 'suppliers',
        description: `Verified receipt of ${quantity} ${product.name} units for supply request ${request._id}${notes ? `; receipt notes: ${notes}` : ''}.`,
        relatedRecordId: request._id, session
      });
      await notifyUsers([request.supplier], {
        type: 'supply-request', title: 'Delivery received',
        message: `The warehouse verified receipt of ${quantity} ${product.name} units.`,
        relatedType: 'SupplyRequest', relatedId: request._id,
        dedupeKey: `supply-request-received:${request._id}`
      }, session);
      updatedRequest = request;
    });
    res.json(updatedRequest);
  } catch (error) {
    if (error.code === 11000) {
      error.statusCode = 409;
      error.message = 'A batch with this number already exists for the product at this warehouse';
      error.code = 'SUPPLY_BATCH_DUPLICATE';
    }
    next(error);
  } finally { await session.endSession(); }
};

exports.uploadAuth = (req, res) => {
  try { res.json(imagekit.getAuthenticationParameters()); } catch (error) { res.status(500).json({ message: 'ImageKit is not configured' }); }
};
