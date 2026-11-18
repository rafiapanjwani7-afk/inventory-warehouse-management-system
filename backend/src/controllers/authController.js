const jwt = require('jsonwebtoken');
const User = require('../models/User');

const signToken = id => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, phone, role } = req.body;
    const allowed = ['warehouseManager', 'supplier', 'salesRepresentative'];
    if (!allowed.includes(role || 'salesRepresentative')) return res.status(403).json({ message: 'Public registration cannot create admin accounts' });
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({ name, email, password, phone, role: role || 'salesRepresentative' });
    res.status(201).json({ token: signToken(user._id), user: await User.findById(user._id).select('-password') });
  } catch (error) { next(error); }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) return res.status(401).json({ message: 'Invalid email or password' });
    res.json({ token: signToken(user._id), user: await User.findById(user._id).select('-password') });
  } catch (error) { next(error); }
};

exports.me = async (req, res) => res.json(req.user);
