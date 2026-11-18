const User = require('../models/User');
const imagekit = require('../config/imagekit');

exports.create = async (req, res, next) => {
  try {
    const { name, email, password, phone, role, assignedWarehouses } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({ name, email, password, phone, role, assignedWarehouses });
    res.status(201).json(await User.findById(user._id).select('-password'));
  } catch (error) { next(error); }
};
exports.list = async (req, res, next) => {
  try { res.json(await User.find().populate('assignedWarehouses', 'name location').select('-password').sort({ createdAt: -1 }));
  } catch (error) { next(error); }
};
exports.get = async (req, res, next) => {
  try { const user = await User.findById(req.params.id).populate('assignedWarehouses').select('-password'); if (!user) return res.status(404).json({ message: 'User not found' }); res.json(user); } catch (error) { next(error); }
};
exports.update = async (req, res, next) => {
  try {
    const allowed = ['name', 'email', 'phone', 'role', 'assignedWarehouses', 'image', 'imageFileId'];
    const updates = {};
    allowed.forEach(key => { if (req.body[key] !== undefined) updates[key] = req.body[key]; });
    const old = await User.findById(req.params.id);
    if (!old) return res.status(404).json({ message: 'User not found' });
    if (updates.imageFileId && old.imageFileId && updates.imageFileId !== old.imageFileId) await imagekit.deleteFile(old.imageFileId).catch(() => {});
    if (req.body.password) {
      old.password = req.body.password;
      await old.save();
    }
    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }).select('-password');
    res.json(user);
  } catch (error) { next(error); }
};
exports.remove = async (req, res, next) => {
  try { const user = await User.findByIdAndDelete(req.params.id); if (!user) return res.status(404).json({ message: 'User not found' }); if (user.imageFileId) await imagekit.deleteFile(user.imageFileId).catch(() => {}); res.json({ message: 'User deleted' }); } catch (error) { next(error); }
};
