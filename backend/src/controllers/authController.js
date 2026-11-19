const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { recordActivity } = require('../services/activityService');

const signToken = id => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword, phone, role } = req.body;
    const allowed = ['supplier', 'salesRepresentative'];
    if (!name || !name.trim() || name.trim().length > 100) return res.status(400).json({ message: 'Full name is required' });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: 'A valid email address is required' });
    if (!phone || !phone.trim()) return res.status(400).json({ message: 'Phone number is required' });
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) return res.status(400).json({ message: 'Password must be between 6 and 128 characters' });
    if (typeof confirmPassword !== 'string' || confirmPassword !== password) return res.status(400).json({ message: 'Password confirmation does not match' });
    if (!allowed.includes(role)) return res.status(403).json({ message: 'Public registration is limited to Supplier and Sales Representative accounts' });
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({ name, email, password, phone, role: role || 'salesRepresentative' });
    await recordActivity(req, { action: 'user-registered', module: 'users', description: `Registered account ${user.email}.`, relatedRecordId: user._id, actor: user });
    res.status(201).json({ token: signToken(user._id), user: await User.findById(user._id).select('-password') });
  } catch (error) { next(error); }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) return res.status(401).json({ message: 'Invalid email or password' });
    if (!user.isActive) return res.status(403).json({ message: 'This account is inactive. Contact the Super Admin.' });
    await recordActivity(req, { action: 'login', module: 'auth', description: 'Signed in successfully.', relatedRecordId: user._id, actor: user });
    res.json({ token: signToken(user._id), user: await User.findById(user._id).select('-password') });
  } catch (error) { next(error); }
};

exports.me = async (req, res) => res.json(req.user);
