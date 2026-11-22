const mongoose = require('mongoose');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const imagekit = require('../config/imagekit');
const { recordActivity } = require('../services/activityService');

const isValidEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const MAX_WAREHOUSES_PER_MANAGER = 3;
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


const normalizeWarehouseIds = async (
  ids,
  { allowEmpty = false, session = null } = {}
) => {
  if (!Array.isArray(ids)) {
    throw Object.assign(
      new Error('Warehouse IDs must be provided as an array'),
      { statusCode: 400 }
    );
  }

  if (!allowEmpty && !ids.length) {
    throw Object.assign(
      new Error('Select at least one warehouse'),
      { statusCode: 400 }
    );
  }

  if (ids.some(id => !mongoose.Types.ObjectId.isValid(id))) {
    throw Object.assign(
      new Error('One or more selected warehouse IDs are invalid'),
      { statusCode: 400 }
    );
  }

  const uniqueIds = [...new Set(ids.map(id => id.toString()))];

  if (uniqueIds.length > MAX_WAREHOUSES_PER_MANAGER) {
    throw Object.assign(
      new Error(
        `A manager can be assigned to a maximum of ${MAX_WAREHOUSES_PER_MANAGER} warehouses`
      ),
      { statusCode: 400 }
    );
  }

  const found = await Warehouse.countDocuments({
    _id: { $in: uniqueIds }
  }).session(session);

  if (found !== uniqueIds.length) {
    throw Object.assign(
      new Error('One or more selected warehouses do not exist'),
      { statusCode: 400 }
    );
  }

  return uniqueIds;
};

const getRequestedWarehouseIds = body => {
  // New frontend sends warehouseIds.
  if (body.warehouseIds !== undefined) return body.warehouseIds;

  // Backward compatibility with older frontend.
  if (body.warehouseId !== undefined) {
    return body.warehouseId ? [body.warehouseId] : [];
  }

  return undefined;
};

// Synchronize only this manager's assignments.
// Other managers assigned to the same warehouse remain untouched.
const syncManagerWarehouses = async (manager, newWarehouseIds, session) => {
  const oldIds = (manager.assignedWarehouses || []).map(id => id.toString());

  const removedIds = oldIds.filter(id => !newWarehouseIds.includes(id));
  const addedIds = newWarehouseIds.filter(id => !oldIds.includes(id));

  if (removedIds.length) {
    await Warehouse.updateMany(
      { _id: { $in: removedIds } },
      { $pull: { managers: manager._id } },
      { session }
    );
  }

  if (addedIds.length) {
    await Warehouse.updateMany(
      { _id: { $in: addedIds } },
      { $addToSet: { managers: manager._id } },
      { session }
    );
  }

  // Keep both sides of the relationship synchronized.
  manager.assignedWarehouses = newWarehouseIds;
  await manager.save({ session });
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
    const { name, email, password, phone, role } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return res.status(400).json({ message: 'Name must be between 1 and 100 characters' });
    if (typeof email !== 'string' || email.trim().length > 254 || !isValidEmail(email.trim())) return res.status(400).json({ message: 'A valid email address is required' });
    if (!password || typeof password !== 'string' || password.length < 6 || password.length > 128) return res.status(400).json({ message: 'Password must be between 6 and 128 characters' });
    const permittedRoles = ['supplier', 'salesRepresentative'];
    if (!permittedRoles.includes(role)) return res.status(403).json({ message: 'Super Admin and Warehouse Manager accounts must use their protected account workflows' });
    const existing = await User.findOne({ email: email.trim().toLowerCase() });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({
      name, email: email.trim().toLowerCase(), password, phone, role
    });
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
    res.json(await User.find(filter).populate('assignedWarehouses', 'name location city address').select('-password').sort({ createdAt: -1 }));
  } catch (error) { next(error); }
};
exports.get = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .populate({
        path: 'assignedWarehouses',
        select: 'name location city address capacity manager managers',
        populate: [
          { path: 'manager', select: 'name email' },
          { path: 'managers', select: 'name email isActive applicationStatus' }
        ]
      })
      .select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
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
    if (updates.role !== undefined && updates.role !== old.role
      && (updates.role === 'warehouseManager' || old.role === 'warehouseManager')) {
      return res.status(400).json({ message: 'Use the Warehouse Manager approval and management workflows to change this role' });
    }
    if (old.role === 'superAdmin' && updates.role !== undefined) {
      return res.status(403).json({ message: 'The Super Admin role cannot be changed' });
    }
    if (typeof updates.isActive === 'string') updates.isActive = updates.isActive === 'true';
    if (old.role === 'superAdmin' && updates.isActive !== undefined && updates.isActive !== true) {
      return res.status(403).json({ message: 'The Super Admin account cannot be deactivated' });
    }
    if (old.role === 'warehouseManager' && ['pending', 'rejected'].includes(old.applicationStatus)
      && (updates.assignedWarehouses !== undefined || updates.isActive === true)) {
      return res.status(400).json({ message: 'Use the manager approval workflow to assign or activate this account' });
    }
    if (old.role === 'warehouseManager' && updates.assignedWarehouses !== undefined) {
      return res.status(400).json({ message: 'Use the Warehouse Managers page to change warehouse assignments' });
    }
    const newRole = updates.role || old.role;
    if (newRole === 'warehouseManager') {
      if (updates.assignedWarehouses !== undefined) {
        updates.assignedWarehouses = await normalizeWarehouseIds(updates.assignedWarehouses);
      }
      const assigned = updates.assignedWarehouses || old.assignedWarehouses;
      if (!assigned || !assigned.length) {
        return res.status(400).json({ message: 'Assign at least one warehouse to a Warehouse Manager' });
      }
      if (updates.isActive === true && ['pending', 'rejected'].includes(old.applicationStatus)) {
        return res.status(400).json({ message: 'Only an approved Warehouse Manager can be activated' });
      }
      if (updates.role === 'warehouseManager' && old.role !== 'warehouseManager') {
        updates.applicationStatus = 'approved';
      }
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

exports.managerRequests = async (req, res, next) => {
  try {
    const requests = await User.find({ role: 'warehouseManager', applicationStatus: 'pending' })
      .select('-password')
      .sort({ createdAt: 1 });
    res.json(requests);
  } catch (error) { next(error); }
};

exports.warehouseManagers = async (req, res, next) => {
  try {
    const managers = await User.find({ role: 'warehouseManager' })
      .populate({
        path: 'assignedWarehouses',
        select: 'name location city address capacity manager managers',
        populate: [
          { path: 'manager', select: 'name email' },
          { path: 'managers', select: 'name email isActive applicationStatus' }
        ]
      })
      .select('-password')
      .sort({ createdAt: -1 });

    res.json(managers);
  } catch (error) {
    next(error);
  }
};

const assertWarehouseAvailable = async (warehouse, managerId, session) => {
  if (warehouse.manager && warehouse.manager.toString() !== managerId.toString()) {
    throw Object.assign(new Error('This warehouse is already assigned to another manager'), { statusCode: 409 });
  }
  const otherManager = await User.exists({
    role: 'warehouseManager',
    _id: { $ne: managerId },
    assignedWarehouses: warehouse._id
  }).session(session || null);
  if (otherManager) {
    throw Object.assign(new Error('This warehouse is already assigned to another manager'), { statusCode: 409 });
  }
};

exports.approveManager = async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid manager ID' });
  }

  const requestedIds = getRequestedWarehouseIds(req.body);

  if (requestedIds === undefined) {
    return res.status(400).json({
      message: 'Select at least one warehouse to approve this application'
    });
  }

  const session = await mongoose.startSession();
  let approvedManager;

  try {
    await session.withTransaction(async () => {
      const manager = await User.findOne({
        _id: req.params.id,
        role: 'warehouseManager',
        applicationStatus: 'pending'
      }).session(session);

      if (!manager) {
        throw Object.assign(
          new Error('Pending Warehouse Manager application not found'),
          { statusCode: 404 }
        );
      }

      const warehouseIds = await normalizeWarehouseIds(requestedIds, {
        session
      });

      await syncManagerWarehouses(manager, warehouseIds, session);

      manager.applicationStatus = 'approved';
      manager.isActive = true;
      await manager.save({ session });

      const warehouses = await Warehouse.find({
        _id: { $in: warehouseIds }
      }).session(session);

      const warehouseNames = warehouses.map(warehouse => warehouse.name).join(', ');

      await recordActivity(req, {
        action: 'warehouse-manager-approved',
        module: 'users',
        description: `Approved Warehouse Manager ${manager.email} and assigned warehouses: ${warehouseNames}.`,
        relatedRecordId: manager._id,
        session
      });

      approvedManager = await User.findById(manager._id)
        .populate('assignedWarehouses', 'name location city address capacity')
        .select('-password')
        .session(session);
    });

    res.json(approvedManager);
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

exports.rejectManager = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid manager ID' });
    }

    let manager;

    await session.withTransaction(async () => {
      manager = await User.findOne({
        _id: req.params.id,
        role: 'warehouseManager',
        applicationStatus: 'pending'
      }).session(session);

      if (!manager) {
        throw Object.assign(
          new Error('Pending Warehouse Manager application not found'),
          { statusCode: 404 }
        );
      }

      await syncManagerWarehouses(manager, [], session);

      manager.applicationStatus = 'rejected';
      manager.isActive = false;
      await manager.save({ session });

      await recordActivity(req, {
        action: 'warehouse-manager-rejected',
        module: 'users',
        description: `Rejected Warehouse Manager application ${manager.email}.`,
        relatedRecordId: manager._id,
        session
      });
    });

    res.json(await User.findById(manager._id).select('-password'));
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

exports.assignManagerWarehouse = async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid manager ID' });
  }

  const requestedIds = getRequestedWarehouseIds(req.body);

  if (requestedIds === undefined) {
    return res.status(400).json({
      message: 'Please provide warehouseIds'
    });
  }

  const session = await mongoose.startSession();
  let updatedManager;

  try {
    await session.withTransaction(async () => {
      const manager = await User.findOne({
        _id: req.params.id,
        role: 'warehouseManager'
      }).session(session);

      if (!manager) {
        throw Object.assign(new Error('Warehouse Manager not found'), {
          statusCode: 404
        });
      }

      if (['pending', 'rejected'].includes(manager.applicationStatus)) {
        throw Object.assign(
          new Error('Only approved Warehouse Managers can be assigned warehouses'),
          { statusCode: 400 }
        );
      }

      // Empty array is allowed here to remove all assignments.
      const warehouseIds = await normalizeWarehouseIds(requestedIds, {
        allowEmpty: true,
        session
      });

      await syncManagerWarehouses(manager, warehouseIds, session);

      await recordActivity(req, {
        action: 'warehouse-manager-assigned',
        module: 'users',
        description: warehouseIds.length
          ? `Updated warehouse assignments for ${manager.email}.`
          : `Removed all warehouse assignments from ${manager.email}.`,
        relatedRecordId: manager._id,
        session
      });

      updatedManager = await User.findById(manager._id)
        .populate('assignedWarehouses', 'name location city address capacity')
        .select('-password')
        .session(session);
    });

    res.json(updatedManager);
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

exports.setManagerActive = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid manager ID' });
    if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ message: 'isActive must be a boolean' });
    const manager = await User.findOne({ _id: req.params.id, role: 'warehouseManager' });
    if (!manager) return res.status(404).json({ message: 'Warehouse Manager not found' });
    if (req.body.isActive) {
      if (['pending', 'rejected'].includes(manager.applicationStatus)) {
        return res.status(400).json({ message: 'Only approved Warehouse Managers can be activated' });
      }
      if (!manager.assignedWarehouses.length) {
        return res.status(400).json({ message: 'Assign a warehouse before activating this manager' });
      }
      const assignedCount = await Warehouse.countDocuments({ _id: { $in: manager.assignedWarehouses } });
      if (assignedCount !== manager.assignedWarehouses.length) {
        return res.status(400).json({ message: 'One or more assigned warehouses no longer exist' });
      }
    }
    manager.isActive = req.body.isActive;
    await manager.save();
    await recordActivity(req, {
      action: req.body.isActive ? 'warehouse-manager-activated' : 'warehouse-manager-deactivated',
      module: 'users',
      description: `${req.body.isActive ? 'Activated' : 'Deactivated'} Warehouse Manager ${manager.email}.`,
      relatedRecordId: manager._id
    });
    res.json(await User.findById(manager._id)
      .populate('assignedWarehouses', 'name location city address')
      .select('-password'));
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    let user;

    await session.withTransaction(async () => {
      user = await User.findById(req.params.id).session(session);

      if (!user) {
        throw Object.assign(new Error('User not found'), {
          statusCode: 404
        });
      }

      if (user.role === 'superAdmin') {
        throw Object.assign(
          new Error('The Super Admin account cannot be deleted'),
          { statusCode: 403 }
        );
      }

      if (user._id.toString() === req.user._id.toString()) {
        throw Object.assign(new Error('You cannot delete your own account'), {
          statusCode: 403
        });
      }

      if (user.role === 'warehouseManager') {
        // Remove this manager from the new multi-manager field.
        await Warehouse.updateMany(
          { managers: user._id },
          { $pull: { managers: user._id } },
          { session }
        );

        // Remove only this manager's legacy reference.
        await Warehouse.updateMany(
          { manager: user._id },
          { $unset: { manager: 1 } },
          { session }
        );
      }

      await User.findByIdAndDelete(user._id).session(session);

      await recordActivity(req, {
        action: 'user-deleted',
        module: 'users',
        description: `Deleted user ${user.email}.`,
        relatedRecordId: user._id,
        session
      });
    });

    if (user.imageFileId) {
      await imagekit.deleteFile(user.imageFileId).catch(error =>
        console.error(
          `ImageKit cleanup failed for user ${user._id}:`,
          error.message
        )
      );
    }

    res.json({ message: 'User deleted' });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};
