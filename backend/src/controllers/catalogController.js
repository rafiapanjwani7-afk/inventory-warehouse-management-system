
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const imagekit = require('../config/imagekit');
const User = require('../models/User');
const { recordActivity } = require('../services/activityService');

const getManagerIds = warehouse => [
  ...new Set([
    ...(warehouse.managers || []).map(id => String(id._id || id)),
    ...(warehouse.manager ? [String(warehouse.manager._id || warehouse.manager)] : [])
  ])
];

const getRequestedManagerIds = body => {
  if (body.managerIds !== undefined) return body.managerIds;
  if (body.managers !== undefined) return body.managers;
  if (body.manager !== undefined) return body.manager ? [body.manager] : [];
  return undefined;
};

const validateManagerIds = async ids => {
  if (!Array.isArray(ids)) {
    throw Object.assign(new Error('Manager IDs must be an array'), { statusCode: 400 });
  }

  if (ids.some(id => !mongoose.Types.ObjectId.isValid(id))) {
    throw Object.assign(new Error('One or more Warehouse Manager IDs are invalid'), { statusCode: 400 });
  }

  const uniqueIds = [...new Set(ids.map(String))];

  if (!uniqueIds.length) return [];

  const managers = await User.find({
    _id: { $in: uniqueIds },
    role: 'warehouseManager',
    isActive: true
  }).select('_id applicationStatus');

  if (managers.length !== uniqueIds.length) {
    throw Object.assign(new Error('One or more selected managers do not exist or are inactive'), { statusCode: 400 });
  }

  if (managers.some(manager =>
    ['pending', 'rejected'].includes(manager.applicationStatus)
  )) {
    throw Object.assign(new Error('Only active, approved Warehouse Managers can be assigned'), { statusCode: 400 });
  }

  return uniqueIds;
};

// ---------------- PRODUCTS ----------------

exports.listProducts = async (req, res, next) => {
  try {
    const { search, category, supplier, page = 1, limit = 20 } = req.query;
    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (!Number.isInteger(pageNumber) || pageNumber < 1 ||
      !Number.isInteger(limitNumber) || limitNumber < 1) {
      return res.status(400).json({
        message: 'Page and limit must be positive whole numbers'
      });
    }

    if (limitNumber > 100) {
      return res.status(400).json({ message: 'Limit cannot exceed 100' });
    }

    const filter = {};

    if (req.user.role === 'supplier') filter.supplier = req.user._id;

    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { sku: new RegExp(search, 'i') }
      ];
    }

    if (category) filter.category = category;
    if (supplier && req.user.role !== 'supplier') filter.supplier = supplier;

    const skip = (pageNumber - 1) * limitNumber;

    const [items, total] = await Promise.all([
      Product.find(filter)
        .populate('supplier', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNumber),
      Product.countDocuments(filter)
    ]);

    res.json({
      items: items.map(item => ({
        ...item.toObject(),
        minimumStock: item.lowStockLimit
      })),
      total,
      page: pageNumber,
      pages: Math.ceil(total / limitNumber)
    });
  } catch (error) {
    next(error);
  }
};

exports.createProduct = async (req, res, next) => {
  try {
    const {
      name, description, sku, category, price,
      trackExpiry, imageUrl, imageFileId, supplier
    } = req.body;

    const lowStockLimit = req.body.minimumStock ?? req.body.lowStockLimit;

    const product = await Product.create({
      name,
      description,
      sku,
      category,
      price,
      lowStockLimit,
      trackExpiry,
      imageUrl,
      imageFileId,
      supplier,
      createdBy: req.user._id
    });

    await recordActivity(req, {
      action: 'product-created',
      module: 'products',
      description: `Created product ${product.name} (${product.sku}).`,
      relatedRecordId: product._id
    });

    res.status(201).json({
      ...product.toObject(),
      minimumStock: product.lowStockLimit
    });
  } catch (error) {
    next(error);
  }
};

exports.getProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate('supplier', 'name email phone image');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const stockFilter = { product: product._id };

    if (req.user.role === 'warehouseManager') {
      stockFilter.warehouse = { $in: req.user.assignedWarehouses || [] };
    }

    const stock = await Stock.find(stockFilter)
      .populate('warehouse', 'name location');

    const InventoryBatch = require('../models/InventoryBatch');
    const batchFilter = { product: product._id };

    if (req.user.role === 'warehouseManager') {
      batchFilter.warehouse = { $in: req.user.assignedWarehouses || [] };
    }

    const batches = await InventoryBatch.find(batchFilter)
      .populate('warehouse', 'name location')
      .sort({ expiryDate: 1 });

    res.json({
      ...product.toObject(),
      minimumStock: product.lowStockLimit,
      stock,
      batches
    });
  } catch (error) {
    next(error);
  }
};

exports.updateProduct = async (req, res, next) => {
  try {
    const old = await Product.findById(req.params.id);

    if (!old) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const allowed = [
      'name', 'description', 'sku', 'category', 'price',
      'lowStockLimit', 'trackExpiry', 'imageUrl',
      'imageFileId', 'supplier'
    ];

    const updates = {};

    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (req.body.minimumStock !== undefined) {
      updates.lowStockLimit = req.body.minimumStock;
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    if (updates.imageFileId && old.imageFileId &&
      updates.imageFileId !== old.imageFileId) {
      await imagekit.deleteFile(old.imageFileId).catch(error =>
        console.error(`ImageKit cleanup failed for product ${old._id}:`, error.message)
      );
    }

    await recordActivity(req, {
      action: 'product-updated',
      module: 'products',
      description: `Updated product ${product.name} (${product.sku}).`,
      relatedRecordId: product._id
    });

    res.json({
      ...product.toObject(),
      minimumStock: product.lowStockLimit
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (product.imageFileId) {
      await imagekit.deleteFile(product.imageFileId).catch(error =>
        console.error(`ImageKit cleanup failed for product ${product._id}:`, error.message)
      );
    }

    await Stock.deleteMany({ product: product._id });

    await recordActivity(req, {
      action: 'product-deleted',
      module: 'products',
      description: `Deleted product ${product.name} (${product.sku}).`,
      relatedRecordId: product._id
    });

    res.json({ message: 'Product deleted' });
  } catch (error) {
    next(error);
  }
};

// ---------------- WAREHOUSES ----------------

exports.listWarehouses = async (req, res, next) => {
  try {
    const filter = req.user.role === 'warehouseManager'
      ? { _id: { $in: req.user.assignedWarehouses || [] } }
      : {};

    const warehouses = await Warehouse.find(filter)
      .populate('manager', 'name email isActive applicationStatus')
      .populate('managers', 'name email isActive applicationStatus');

    res.json(warehouses);
  } catch (error) {
    next(error);
  }
};

exports.createWarehouse = async (req, res, next) => {
  try {
    const { name, city, address, capacity } = req.body;

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
      return res.status(400).json({
        message: 'Warehouse name is required and must be 120 characters or fewer'
      });
    }

    if (typeof city !== 'string' || !city.trim() || city.trim().length > 100) {
      return res.status(400).json({
        message: 'City is required and must be 100 characters or fewer'
      });
    }

    if (typeof address !== 'string' || !address.trim() || address.trim().length > 500) {
      return res.status(400).json({
        message: 'Address is required and must be 500 characters or fewer'
      });
    }

    if (!Number.isFinite(Number(capacity)) || Number(capacity) < 0) {
      return res.status(400).json({
        message: 'Capacity must be a non-negative number'
      });
    }

    const requestedIds = getRequestedManagerIds(req.body);
    const managerIds = requestedIds === undefined
      ? []
      : await validateManagerIds(requestedIds);

    const warehouse = await Warehouse.create({
      name: name.trim(),
      city: city.trim(),
      address: address.trim(),
      location: address.trim(),
      capacity: Number(capacity),
      managers: managerIds,
      // Legacy compatibility: retain one manager reference for older code.
      manager: managerIds[0] || undefined
    });

    if (managerIds.length) {
      await User.updateMany(
        { _id: { $in: managerIds } },
        { $addToSet: { assignedWarehouses: warehouse._id } }
      );
    }

    await recordActivity(req, {
      action: 'warehouse-created',
      module: 'warehouses',
      description: `Created warehouse ${warehouse.name}.`,
      relatedRecordId: warehouse._id
    });

    const result = await Warehouse.findById(warehouse._id)
      .populate('manager', 'name email')
      .populate('managers', 'name email');

    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

exports.getWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id)
      .populate('manager', 'name email')
      .populate('managers', 'name email');

    if (!warehouse) {
      return res.status(404).json({ message: 'Warehouse not found' });
    }

    if (
      req.user.role === 'warehouseManager' &&
      !(req.user.assignedWarehouses || []).some(
        id => id.toString() === warehouse._id.toString()
      )
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const filter = { warehouse: warehouse._id };

    const [stock, batches] = await Promise.all([
      Stock.find(filter).populate('product', 'name sku category'),
      require('../models/InventoryBatch')
        .find(filter)
        .populate('product', 'name sku')
        .sort({ expiryDate: 1 })
    ]);

    res.json({
      ...warehouse.toObject(),
      stock,
      batches
    });
  } catch (error) {
    next(error);
  }
};

exports.updateWarehouse = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    let updatedWarehouse;

    await session.withTransaction(async () => {
      const old = await Warehouse.findById(req.params.id).session(session);

      if (!old) {
        throw Object.assign(new Error('Warehouse not found'), { statusCode: 404 });
      }

      const updates = {};

      for (const field of ['name', 'location', 'city', 'address', 'capacity']) {
        if (req.body[field] !== undefined) updates[field] = req.body[field];
      }

      if (updates.name !== undefined &&
        (typeof updates.name !== 'string' ||
          !updates.name.trim() ||
          updates.name.trim().length > 120)) {
        throw Object.assign(new Error('Warehouse name is invalid'), { statusCode: 400 });
      }

      for (const field of ['location', 'city', 'address']) {
        if (updates[field] !== undefined) {
          const max = field === 'city' ? 100 : 500;

          if (typeof updates[field] !== 'string' ||
            !updates[field].trim() ||
            updates[field].trim().length > max) {
            throw Object.assign(new Error(`${field} is invalid`), { statusCode: 400 });
          }

          updates[field] = updates[field].trim();
        }
      }

      if (typeof updates.name === 'string') {
        updates.name = updates.name.trim();
      }

      if (updates.capacity !== undefined) {
        if (!Number.isFinite(Number(updates.capacity)) || Number(updates.capacity) < 0) {
          throw Object.assign(new Error('Capacity must be a non-negative number'), { statusCode: 400 });
        }

        updates.capacity = Number(updates.capacity);
      }

      const requestedIds = getRequestedManagerIds(req.body);
      const changingManagers = requestedIds !== undefined;

      if (changingManagers) {
        const managerIds = await validateManagerIds(requestedIds);

        const previousIds = getManagerIds(old);
        const removedIds = previousIds.filter(id => !managerIds.includes(id));
        const addedIds = managerIds.filter(id => !previousIds.includes(id));

        updates.managers = managerIds;
        updates.manager = managerIds[0] || null;

        if (removedIds.length) {
          await User.updateMany(
            { _id: { $in: removedIds } },
            { $pull: { assignedWarehouses: old._id } },
            { session }
          );
        }

        if (addedIds.length) {
          await User.updateMany(
            { _id: { $in: addedIds } },
            { $addToSet: { assignedWarehouses: old._id } },
            { session }
          );
        }
      }

      updatedWarehouse = await Warehouse.findByIdAndUpdate(
        req.params.id,
        { $set: updates },
        { new: true, runValidators: true, session }
      )
        .populate('manager', 'name email')
        .populate('managers', 'name email');

      await recordActivity(req, {
        action: 'warehouse-updated',
        module: 'warehouses',
        description: `Updated warehouse ${updatedWarehouse.name}.`,
        relatedRecordId: updatedWarehouse._id,
        session
      });
    });

    res.json(updatedWarehouse);
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

exports.deleteWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);

    if (!warehouse) {
      return res.status(404).json({ message: 'Warehouse not found' });
    }

    // Remove only this warehouse from every assigned manager.
    await User.updateMany(
      { assignedWarehouses: warehouse._id },
      { $pull: { assignedWarehouses: warehouse._id } }
    );

    await Warehouse.findByIdAndDelete(req.params.id);

    await Stock.deleteMany({ warehouse: req.params.id });

    await recordActivity(req, {
      action: 'warehouse-deleted',
      module: 'warehouses',
      description: `Deleted warehouse ${warehouse.name}.`,
      relatedRecordId: warehouse._id
    });

    res.json({ message: 'Warehouse deleted' });
  } catch (error) {
    next(error);
  }
};
