const ActivityLog = require('../models/ActivityLog');
const mongoose = require('mongoose');

exports.list = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const filter = {};
    if (req.query.module) filter.module = req.query.module;
    if (req.query.user) {
      if (!mongoose.isValidObjectId(req.query.user)) return res.status(400).json({ message: 'Invalid user filter' });
      filter.user = req.query.user;
    }
    if (req.query.search) filter.$or = [
      { description: new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      { action: new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
    ];
    if (req.query.from || req.query.to) {
      for (const key of ['from', 'to']) {
        if (req.query[key] && Number.isNaN(new Date(req.query[key]).getTime())) {
          return res.status(400).json({ message: `Invalid ${key} date filter` });
        }
      }
      if (req.query.from && req.query.to && new Date(req.query.from) > new Date(req.query.to)) {
        return res.status(400).json({ message: 'The start date must not be after the end date' });
      }
      filter.createdAt = {};
      if (req.query.from) filter.createdAt.$gte = new Date(`${req.query.from.slice(0, 10)}T00:00:00.000Z`);
      if (req.query.to) filter.createdAt.$lte = new Date(`${req.query.to.slice(0, 10)}T23:59:59.999Z`);
    }
    const [items, total] = await Promise.all([
      ActivityLog.find(filter).populate('user', 'name email role').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      ActivityLog.countDocuments(filter)
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) });
  } catch (error) { next(error); }
};
