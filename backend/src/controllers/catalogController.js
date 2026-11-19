const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const imagekit = require('../config/imagekit');
const User = require('../models/User');
const { recordActivity } = require('../services/activityService');

exports.listProducts = async (req, res, next) => {
  try {
    const { search, category, supplier, page = 1, limit = 20 } = req.query;
    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || !Number.isInteger(limitNumber) || limitNumber < 1) {
      return res.status(400).json({ message: 'Page and limit must be positive whole numbers' });
    }
    if (limitNumber > 100) return res.status(400).json({ message: 'Limit cannot exceed 100' });
    const filter = {};
    if (req.user.role === 'supplier') filter.supplier = req.user._id;
    if (search) filter.$or = [{ name: new RegExp(search, 'i') }, { sku: new RegExp(search, 'i') }];
    if (category) filter.category = category;
    if (supplier && req.user.role !== 'supplier') filter.supplier = supplier;
    const skip = (pageNumber - 1) * limitNumber;
    const [items, total] = await Promise.all([
      Product.find(filter).populate('supplier', 'name email').sort({ createdAt: -1 }).skip(skip).limit(limitNumber),
      Product.countDocuments(filter)
    ]);
    res.json({ items, total, page: pageNumber, pages: Math.ceil(total / limitNumber) });
  } catch (error) { next(error); }
};
exports.createProduct = async (req, res, next) => {
  try {
    const { name, description, sku, category, price, lowStockLimit, trackExpiry, imageUrl, imageFileId, supplier } = req.body;
    const product = await Product.create({
      name, description, sku, category, price, lowStockLimit, trackExpiry,
      imageUrl, imageFileId, supplier, createdBy: req.user._id
    });
    await recordActivity(req, { action: 'product-created', module: 'products', description: `Created product ${product.name} (${product.sku}).`, relatedRecordId: product._id });
    res.status(201).json(product);
  } catch (error) { next(error); }
};
exports.getProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id).populate('supplier', 'name email phone image');
    if (!product) return res.status(404).json({ message: 'Product not found' });
    const stockFilter = { product: product._id };
    if (req.user.role === 'warehouseManager') stockFilter.warehouse = { $in: req.user.assignedWarehouses };
    const stock = await Stock.find(stockFilter).populate('warehouse', 'name location');
    const InventoryBatch = require('../models/InventoryBatch');
    const batchFilter = { product: product._id };
    if (req.user.role === 'warehouseManager') batchFilter.warehouse = { $in: req.user.assignedWarehouses };
    const batches = await InventoryBatch.find(batchFilter)
      .populate('warehouse', 'name location')
      .sort({ expiryDate: 1 });
    res.json({ ...product.toObject(), stock, batches });
  } catch (error) { next(error); }
};
exports.updateProduct = async (req, res, next) => {
  try {
    const old = await Product.findById(req.params.id);
    if (!old) return res.status(404).json({ message: 'Product not found' });
    const allowed = ['name', 'description', 'sku', 'category', 'price', 'lowStockLimit', 'trackExpiry', 'imageUrl', 'imageFileId', 'supplier'];
    const updates = {};
    for (const field of allowed) if (req.body[field] !== undefined) updates[field] = req.body[field];
    const product = await Product.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (updates.imageFileId && old.imageFileId && updates.imageFileId !== old.imageFileId) {
      await imagekit.deleteFile(old.imageFileId).catch(error => console.error(`ImageKit cleanup failed for product ${old._id}:`, error.message));
    }
    await recordActivity(req, { action: 'product-updated', module: 'products', description: `Updated product ${product.name} (${product.sku}).`, relatedRecordId: product._id });
    res.json(product);
  } catch (error) { next(error); }
};
exports.deleteProduct = async (req, res, next) => {
  try { const product = await Product.findByIdAndDelete(req.params.id); if (!product) return res.status(404).json({ message: 'Product not found' }); if (product.imageFileId) await imagekit.deleteFile(product.imageFileId).catch(error => console.error(`ImageKit cleanup failed for product ${product._id}:`, error.message)); await Stock.deleteMany({ product: product._id }); await recordActivity(req, { action: 'product-deleted', module: 'products', description: `Deleted product ${product.name} (${product.sku}).`, relatedRecordId: product._id }); res.json({ message: 'Product deleted' }); } catch (error) { next(error); }
};
exports.listWarehouses = async (req, res, next) => {
  try {
    const filter = req.user.role === 'warehouseManager' ? { _id: { $in: req.user.assignedWarehouses } } : {};
    res.json(await Warehouse.find(filter).populate('manager', 'name email'));
  } catch (error) { next(error); }
};
exports.createWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.create(req.body);
    if (req.body.manager) await User.findByIdAndUpdate(req.body.manager, { $addToSet: { assignedWarehouses: warehouse._id } });
    await recordActivity(req, { action: 'warehouse-created', module: 'warehouses', description: `Created warehouse ${warehouse.name}.`, relatedRecordId: warehouse._id });
    res.status(201).json(warehouse);
  } catch (error) { next(error); }
};
exports.getWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id).populate('manager', 'name email');
    if (!warehouse) return res.status(404).json({ message: 'Warehouse not found' });
    if (req.user.role === 'warehouseManager' && !req.user.assignedWarehouses.some(id => id.toString() === warehouse._id.toString())) return res.status(403).json({ message: 'Access denied' });
    const filter = { warehouse: warehouse._id };
    const [stock, batches] = await Promise.all([
      Stock.find(filter).populate('product', 'name sku category'),
      require('../models/InventoryBatch').find(filter).populate('product', 'name sku').sort({ expiryDate: 1 })
    ]);
    res.json({ ...warehouse.toObject(), stock, batches });
  } catch (error) { next(error); }
};
exports.updateWarehouse = async (req, res, next) => {
  try {
    const old = await Warehouse.findById(req.params.id);
    if (!old) return res.status(404).json({ message: 'Warehouse not found' });
    const warehouse = await Warehouse.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (old.manager && old.manager.toString() !== req.body.manager) await User.findByIdAndUpdate(old.manager, { $pull: { assignedWarehouses: warehouse._id } });
    if (req.body.manager) await User.findByIdAndUpdate(req.body.manager, { $addToSet: { assignedWarehouses: warehouse._id } });
    await recordActivity(req, { action: 'warehouse-updated', module: 'warehouses', description: `Updated warehouse ${warehouse.name}.`, relatedRecordId: warehouse._id });
    res.json(warehouse);
  } catch (error) { next(error); }
};
exports.deleteWarehouse = async (req, res, next) => { try { const warehouse=await Warehouse.findByIdAndDelete(req.params.id); if(!warehouse)return res.status(404).json({message:'Warehouse not found'}); await Stock.deleteMany({ warehouse: req.params.id }); await recordActivity(req, { action: 'warehouse-deleted', module: 'warehouses', description: `Deleted warehouse ${warehouse.name}.`, relatedRecordId: warehouse._id }); res.json({ message: 'Warehouse deleted' }); } catch (error) { next(error); } };
