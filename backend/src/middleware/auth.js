const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1] : null;
    if (!token) return res.status(401).json({ message: 'Unauthorized' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
    if (req.user.applicationStatus === 'pending') return res.status(403).json({ message: 'Warehouse Manager application is pending approval' });
    if (req.user.applicationStatus === 'rejected') return res.status(403).json({ message: 'Warehouse Manager application was rejected' });
    if (!req.user.isActive) return res.status(403).json({ message: 'Account is inactive' });
    if (req.user.role === 'warehouseManager' && !req.user.assignedWarehouses.length) {
      return res.status(403).json({ message: 'No warehouse is assigned to this account' });
    }
    next();
  } catch (error) {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'Access denied' });
  }
  next();
};

module.exports = { protect, authorize };
