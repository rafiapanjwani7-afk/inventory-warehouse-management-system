const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { recordActivity } = require('../services/activityService');

const signToken = id => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword, phone, role } = req.body;
    const allowed = ['supplier', 'salesRepresentative', 'warehouseManager'];
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return res.status(400).json({ message: 'Full name is required' });
    if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return res.status(400).json({ message: 'A valid email address is required' });
    if (typeof phone !== 'string' || !phone.trim() || phone.trim().length > 32) return res.status(400).json({ message: 'Phone number is required' });
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) return res.status(400).json({ message: 'Password must be between 6 and 128 characters' });
    if (typeof confirmPassword !== 'string' || confirmPassword !== password) return res.status(400).json({ message: 'Password confirmation does not match' });
    if (!allowed.includes(role)) {
  return res.status(403).json({
    message: 'Public registration is limited to Supplier, Sales Representative, and Warehouse Manager accounts'
  });
}
    const normalizedEmail = email.trim().toLowerCase();
    const managerFields = {};
    if (role === 'warehouseManager') {
      const { city, address, experience = '' } = req.body;
      if (typeof city !== 'string' || !city.trim() || city.trim().length > 100) return res.status(400).json({ message: 'City is required and must be 100 characters or fewer' });
      if (typeof address !== 'string' || !address.trim() || address.trim().length > 500) return res.status(400).json({ message: 'Complete address is required and must be 500 characters or fewer' });
      if (typeof experience !== 'string' || experience.trim().length > 1000) return res.status(400).json({ message: 'Experience must be 1000 characters or fewer' });
      managerFields.city = city.trim();
      managerFields.address = address.trim();
      managerFields.experience = experience.trim();
    }
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const isManagerApplication = role === 'warehouseManager';
    const user = await User.create({
      name: name.trim(), email: normalizedEmail, password, phone: phone.trim(), role,
      ...managerFields,
      ...(isManagerApplication ? { isActive: false, applicationStatus: 'pending', assignedWarehouses: [] } : {})
    });
    await recordActivity(req, { action: 'user-registered', module: 'users', description: `Registered account ${user.email}.`, relatedRecordId: user._id, actor: user });
    const safeUser = await User.findById(user._id).select('-password');
    if (isManagerApplication) {
      return res.status(201).json({
        message: 'Your Warehouse Manager application has been submitted. Please wait for Super Admin approval.',
        user: safeUser
      });
    }
    res.status(201).json({ token: signToken(user._id), user: safeUser });
  } catch (error) { next(error); }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ message: 'Email and password are required' });
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) return res.status(401).json({ message: 'Invalid email or password' });
    if (user.applicationStatus === 'pending') return res.status(403).json({ message: 'Your Warehouse Manager application is pending Super Admin approval.' });
    if (user.applicationStatus === 'rejected') return res.status(403).json({ message: 'Your Warehouse Manager application was rejected. Contact the Super Admin for assistance.' });
    if (user.role === 'warehouseManager' && !user.assignedWarehouses.length) {
      return res.status(403).json({ message: 'A warehouse must be assigned before this account can sign in.' });
    }
    if (!user.isActive) return res.status(403).json({ message: 'This account is inactive. Contact the Super Admin.' });
    await recordActivity(req, { action: 'login', module: 'auth', description: 'Signed in successfully.', relatedRecordId: user._id, actor: user });
    res.json({ token: signToken(user._id), user: await User.findById(user._id).select('-password') });
  } catch (error) { next(error); }
};

exports.me = async (req, res) => res.json(req.user);
