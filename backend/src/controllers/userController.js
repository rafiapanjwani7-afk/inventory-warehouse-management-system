const User = require('../models/User');
const imagekit = require('../config/imagekit');
const { recordActivity } = require('../services/activityService');

const isValidEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const sameImageUrl = (first, second) => {
  try {
    const firstUrl = new URL(first);
    const secondUrl = new URL(second);
    return firstUrl.protocol === 'https:'
      && secondUrl.protocol === 'https:'
      && firstUrl.origin === secondUrl.origin
      && firstUrl.pathname === secondUrl.pathname;
  } catch {
    return false;
  }
};

const isValidProfileImage = async (fileId, image, userId) => {
  const file = await imagekit.getFile(fileId);
  return file.fileType === 'image'
    && ['image/jpeg', 'image/png', 'image/webp'].includes(file.mime)
    && Number(file.size) <= 5 * 1024 * 1024
    && sameImageUrl(file.url, image)
    && file.filePath?.startsWith(`/users/${userId}/`);
};

const removePreviousProfileImage = async (user) => {
  if (!user.imageFileId || !user.image) return;
  try {
    const file = await imagekit.getFile(user.imageFileId);
    if (sameImageUrl(file.url, user.image) && file.filePath?.startsWith(`/users/${user._id}/`)) {
      await imagekit.deleteFile(user.imageFileId);
    }
  } catch (error) {
    console.error(`ImageKit cleanup failed for user ${user._id}:`, error.message);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { name, email, password, phone, role, assignedWarehouses } = req.body;
    if (!name || !name.trim() || name.trim().length > 100) return res.status(400).json({ message: 'Name must be between 1 and 100 characters' });
    if (!email || !isValidEmail(email.trim())) return res.status(400).json({ message: 'A valid email address is required' });
    if (!password || typeof password !== 'string' || password.length < 6 || password.length > 128) return res.status(400).json({ message: 'Password must be between 6 and 128 characters' });
    const permittedRoles = ['warehouseManager', 'supplier', 'salesRepresentative'];
    if (!permittedRoles.includes(role)) return res.status(403).json({ message: 'Super Admin accounts cannot be created and only permitted staff roles may be added' });
    if (role === 'warehouseManager' && (!Array.isArray(assignedWarehouses) || !assignedWarehouses.length)) {
      return res.status(400).json({ message: 'Assign at least one warehouse to a Warehouse Manager' });
    }
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({ name, email, password, phone, role, assignedWarehouses });
    await recordActivity(req, { action: 'user-created', module: 'users', description: `Created user ${user.email}.`, relatedRecordId: user._id });
    res.status(201).json(await User.findById(user._id).select('-password'));
  } catch (error) { next(error); }
};

exports.getOwnProfile = async (req, res) => res.json(req.user);

exports.updateOwnProfile = async (req, res, next) => {
  try {
    const { name, email, phone } = req.body;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
        return res.status(400).json({ message: 'Name must be between 1 and 100 characters' });
      }
      updates.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== 'string' || email.trim().length > 254 || !isValidEmail(email.trim())) {
        return res.status(400).json({ message: 'A valid email address is required' });
      }
      updates.email = email.trim().toLowerCase();
      const existing = await User.exists({ email: updates.email, _id: { $ne: req.user._id } });
      if (existing) return res.status(409).json({ message: 'Email already registered' });
    }

    if (phone !== undefined) {
      if (phone !== null && (typeof phone !== 'string' || phone.trim().length > 32)) {
        return res.status(400).json({ message: 'Phone number must be 32 characters or fewer' });
      }
      updates.phone = typeof phone === 'string' ? phone.trim() : '';
    }

    if (req.user.role === 'supplier') {
      for (const [field, maximum] of [['companyName', 120], ['address', 500], ['businessDetails', 2000]]) {
        if (req.body[field] === undefined) continue;
        if (typeof req.body[field] !== 'string' || req.body[field].trim().length > maximum) {
          return res.status(400).json({ message: `${field} must be ${maximum} characters or fewer` });
        }
        updates[field] = req.body[field].trim();
      }
      if (req.body.productCategories !== undefined) {
        if (!Array.isArray(req.body.productCategories) || req.body.productCategories.length > 30
          || req.body.productCategories.some(category => typeof category !== 'string' || category.trim().length > 80)) {
          return res.status(400).json({ message: 'Product categories must be a list of up to 30 labels, each 80 characters or fewer' });
        }
        updates.productCategories = [...new Set(req.body.productCategories.map(category => category.trim()).filter(Boolean))];
      }
    }

    const hasImage = Object.prototype.hasOwnProperty.call(req.body, 'image');
    const hasImageFileId = Object.prototype.hasOwnProperty.call(req.body, 'imageFileId');
    if (hasImage !== hasImageFileId) {
      return res.status(400).json({ message: 'Image URL and file ID must be provided together' });
    }
    if (hasImage) {
      const image = req.body.image;
      const imageFileId = req.body.imageFileId;
      if (image === null && imageFileId === null) {
        updates.image = null;
        updates.imageFileId = null;
      } else {
        if (typeof image !== 'string' || typeof imageFileId !== 'string' || !image.trim() || !imageFileId.trim()) {
          return res.status(400).json({ message: 'A valid profile image and file ID are required' });
        }
        if (!await isValidProfileImage(imageFileId.trim(), image.trim(), req.user._id.toString())) {
          return res.status(400).json({ message: 'The profile image must be an ImageKit image uploaded to your account folder and be no larger than 5 MB' });
        }
        updates.image = image.trim();
        updates.imageFileId = imageFileId.trim();
      }
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: 'At least one profile field must be provided' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const previousImage = { _id: user._id, image: user.image, imageFileId: user.imageFileId };
    const imageChanged = hasImage && user.imageFileId !== (updates.imageFileId || undefined);
    for (const [field, value] of Object.entries(updates)) {
      if (value === null && (field === 'image' || field === 'imageFileId')) user[field] = undefined;
      else user[field] = value;
    }
    await user.save();

    if (imageChanged) await removePreviousProfileImage(previousImage);
    await recordActivity(req, { action: 'profile-updated', module: 'users', description: 'Updated own profile details.', relatedRecordId: user._id });
    res.json(await User.findById(user._id).select('-password'));
  } catch (error) { next(error); }
};

exports.changeOwnPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    if (typeof currentPassword !== 'string' || !currentPassword
      || typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ message: 'Current password and a new password of at least 6 characters are required' });
    }
    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
      return res.status(400).json({ message: 'Password confirmation does not match' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!await user.comparePassword(currentPassword)) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    if (await user.comparePassword(newPassword)) {
      return res.status(400).json({ message: 'Choose a password different from your current password' });
    }

    user.password = newPassword;
    await user.save();
    await recordActivity(req, { action: 'password-changed', module: 'auth', description: 'Changed account password.', relatedRecordId: user._id });
    res.json({ message: 'Password updated successfully' });
  } catch (error) { next(error); }
};

exports.list = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.role) {
      if (!['superAdmin', 'warehouseManager', 'supplier', 'salesRepresentative'].includes(req.query.role)) {
        return res.status(400).json({ message: 'Invalid role filter' });
      }
      filter.role = req.query.role;
    }
    if (req.query.search) {
      const search = new RegExp(String(req.query.search).trim().slice(0, 100), 'i');
      filter.$or = [{ name: search }, { email: search }];
    }
    res.json(await User.find(filter).populate('assignedWarehouses', 'name location').select('-password').sort({ createdAt: -1 }));
  } catch (error) { next(error); }
};
exports.get = async (req, res, next) => {
  try { const user = await User.findById(req.params.id).populate('assignedWarehouses').select('-password'); if (!user) return res.status(404).json({ message: 'User not found' }); res.json(user); } catch (error) { next(error); }
};
exports.update = async (req, res, next) => {
  try {
    const allowed = ['name', 'email', 'phone', 'role', 'assignedWarehouses', 'image', 'imageFileId', 'isActive'];
    const updates = {};
    allowed.forEach(key => { if (req.body[key] !== undefined) updates[key] = req.body[key]; });
    const old = await User.findById(req.params.id);
    if (!old) return res.status(404).json({ message: 'User not found' });
    if (old.role === 'superAdmin' && req.params.id !== req.user._id.toString()) {
      return res.status(403).json({ message: 'The Super Admin account cannot be modified through another user' });
    }
    if (updates.role && !['warehouseManager', 'supplier', 'salesRepresentative'].includes(updates.role)) {
      return res.status(403).json({ message: 'Super Admin role cannot be granted or duplicated' });
    }
    if (old.role === 'superAdmin' && updates.role !== undefined) {
      return res.status(403).json({ message: 'The Super Admin role cannot be changed' });
    }
    if (typeof updates.isActive === 'string') updates.isActive = updates.isActive === 'true';
    if (old.role === 'superAdmin' && updates.isActive !== undefined && updates.isActive !== true) {
      return res.status(403).json({ message: 'The Super Admin account cannot be deactivated' });
    }
    if (updates.role === 'warehouseManager' && (!Array.isArray(updates.assignedWarehouses) || !updates.assignedWarehouses.length)) {
      return res.status(400).json({ message: 'Assign at least one warehouse to a Warehouse Manager' });
    }
    if (updates.imageFileId && old.imageFileId && updates.imageFileId !== old.imageFileId) {
      await imagekit.deleteFile(old.imageFileId).catch(error => console.error(`ImageKit cleanup failed for user ${old._id}:`, error.message));
    }
    if (req.body.password) {
      if (typeof req.body.password !== 'string' || req.body.password.length < 6 || req.body.password.length > 128) {
        return res.status(400).json({ message: 'Password must be between 6 and 128 characters' });
      }
      old.password = req.body.password;
      await old.save();
    }
    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }).select('-password');
    await recordActivity(req, { action: 'user-updated', module: 'users', description: `Updated user ${user.email}.`, relatedRecordId: user._id });
    res.json(user);
  } catch (error) { next(error); }
};
exports.remove = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'superAdmin') return res.status(403).json({ message: 'The Super Admin account cannot be deleted' });
    if (user._id.toString() === req.user._id.toString()) return res.status(403).json({ message: 'You cannot delete your own account' });
    await User.findByIdAndDelete(req.params.id);
    if (user.imageFileId) await imagekit.deleteFile(user.imageFileId).catch(error => console.error(`ImageKit cleanup failed for user ${user._id}:`, error.message));
    await recordActivity(req, { action: 'user-deleted', module: 'users', description: `Deleted user ${user.email}.`, relatedRecordId: user._id });
    res.json({ message: 'User deleted' });
  } catch (error) { next(error); }
};
