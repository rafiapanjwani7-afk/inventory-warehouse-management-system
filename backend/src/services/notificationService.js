const Notification = require('../models/Notification');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');

exports.notifyUsers = async (userIds, notification, session) => {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map(id => id.toString()))];
  if (!uniqueIds.length) return;
  const operations = uniqueIds.map(userId => ({
    updateOne: {
      filter: { user: userId, dedupeKey: notification.dedupeKey },
      update: { $setOnInsert: { ...notification, user: userId } },
      upsert: true
    }
  }));
  await Notification.bulkWrite(operations, { ordered: true, ...(session ? { session } : {}) });
};

exports.notifyRoles = async (roles, notification, session) => {
  const users = await User.find({ role: { $in: roles } }).select('_id').session(session || null);
  return exports.notifyUsers(users.map(user => user._id), notification, session);
};

exports.notifyWarehouseStakeholders = async (warehouseId, notification, session) => {
  const warehouse = await Warehouse.findById(warehouseId).select('manager').session(session || null);
  const managers = await User.find({
    role: 'warehouseManager',
    assignedWarehouses: warehouseId
  }).select('_id').session(session || null);
  return exports.notifyUsers([
    ...(warehouse?.manager ? [warehouse.manager] : []),
    ...managers.map(manager => manager._id),
    ...(await User.find({ role: 'superAdmin' }).select('_id').session(session || null)).map(admin => admin._id)
  ], notification, session);
};
