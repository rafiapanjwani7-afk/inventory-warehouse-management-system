const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const imagekit = require('../config/imagekit');
const User = require('../models/User');

exports.listProducts = async (req, res, next) => {
  try {
    const { search, category, supplier, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (search) filter.$or = [{ name: new RegExp(search, 'i') }, { sku: new RegExp(search, 'i') }];
    if (category) filter.category = category;
    if (supplier) filter.supplier = supplier;
    const skip = (Number(page) - 1) * Number(limit);
    const [items, total] = await Promise.all([
      Product.find(filter).populate('supplier', 'name email').sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      Product.countDocuments(filter)
    ]);
    res.json({ items, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (error) { next(error); }
};
exports.createProduct = async (req, res, next) => {
  try { const product = await Product.create({ ...req.body, createdBy: req.user._id }); res.status(201).json(product); } catch (error) { next(error); }
};
exports.getProduct = async (req, res, next) => {
  try { const product = await Product.findById(req.params.id).populate('supplier', 'name email phone image'); if (!product) return res.status(404).json({ message: 'Product not found' }); const stock = await Stock.find({ product: product._id }).populate('warehouse', 'name location'); res.json({ ...product.toObject(), stock }); } catch (error) { next(error); }
};
exports.updateProduct = async (req, res, next) => {
  try { const old = await Product.findById(req.params.id); if (!old) return res.status(404).json({ message: 'Product not found' }); if (req.body.imageFileId && old.imageFileId && req.body.imageFileId !== old.imageFileId) await imagekit.deleteFile(old.imageFileId).catch(() => {}); const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); res.json(product); } catch (error) { next(error); }
};
exports.deleteProduct = async (req, res, next) => {
  try { const product = await Product.findByIdAndDelete(req.params.id); if (!product) return res.status(404).json({ message: 'Product not found' }); if (product.imageFileId) await imagekit.deleteFile(product.imageFileId).catch(() => {}); await Stock.deleteMany({ product: product._id }); res.json({ message: 'Product deleted' }); } catch (error) { next(error); }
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
    res.status(201).json(warehouse);
  } catch (error) { next(error); }
};
exports.getWarehouse = async (req, res, next) => {
  try { const warehouse = await Warehouse.findById(req.params.id).populate('manager', 'name email'); if (!warehouse) return res.status(404).json({ message: 'Warehouse not found' }); if (req.user.role === 'warehouseManager' && !req.user.assignedWarehouses.some(id => id.toString() === warehouse._id.toString())) return res.status(403).json({ message: 'Access denied' }); res.json(warehouse); } catch (error) { next(error); }
};
exports.updateWarehouse = async (req, res, next) => {
  try {
    const old = await Warehouse.findById(req.params.id);
    if (!old) return res.status(404).json({ message: 'Warehouse not found' });
    const warehouse = await Warehouse.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (old.manager && old.manager.toString() !== req.body.manager) await User.findByIdAndUpdate(old.manager, { $pull: { assignedWarehouses: warehouse._id } });
    if (req.body.manager) await User.findByIdAndUpdate(req.body.manager, { $addToSet: { assignedWarehouses: warehouse._id } });
    res.json(warehouse);
  } catch (error) { next(error); }
};
exports.deleteWarehouse = async (req, res, next) => { try { await Warehouse.findByIdAndDelete(req.params.id); await Stock.deleteMany({ warehouse: req.params.id }); res.json({ message: 'Warehouse deleted' }); } catch (error) { next(error); } };
