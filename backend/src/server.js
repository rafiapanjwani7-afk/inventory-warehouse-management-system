require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const User = require('./models/User');

const app = express();
const configuredOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(origin => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins = new Set([
  'https://inventory-warehouse-management-syst-blue.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...configuredOrigins
]);
let dbConnectionPromise;

mongoose.connection.on('disconnected', () => {
  dbConnectionPromise = null;
});

const ensureDatabaseConnection = async () => {
  if (mongoose.connection.readyState === 1) return;
  if (!dbConnectionPromise) {
    dbConnectionPromise = connectDB().catch(error => {
      dbConnectionPromise = null;
      throw error;
    });
  }
  await dbConnectionPromise;
};

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.get('/', (req, res) => res.json({
  name: 'StockFlow API',
  status: 'running',
  health: '/api/health'
}));
app.use(async (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  try {
    await ensureDatabaseConnection();
    next();
  } catch (error) {
    next(error);
  }
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/warehouses', require('./routes/warehouseRoutes'));
app.use('/api/stock', require('./routes/stockRoutes'));
app.use('/api/stock-alerts', require('./routes/alertRoutes'));
app.use('/api/transfers', require('./routes/transferRoutes'));
app.use('/api/expiry', require('./routes/expiryRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/activity', require('./routes/activityRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/transactions', require('./routes/transactionRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/supply-requests', require('./routes/supplyRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use(errorHandler);

const start = async () => {
  await ensureDatabaseConnection();
  await migrateLegacyRoles();
  app.listen(process.env.PORT || 5000, () => console.log(`Server running on port ${process.env.PORT || 5000}`));
};

async function migrateLegacyRoles() {
  await User.updateMany({ role: { $exists: false } }, { $set: { role: 'salesRepresentative', isActive: true } });
  await User.updateMany({ isActive: { $exists: false } }, { $set: { isActive: true } });

  const target = await User.findOne({
    $or: [
      { _id: '6afd7de2bd218c4da073d201' },
      { email: 'admin@stockflow.com' }
    ]
  });
  if (target) {
    target.role = 'superAdmin';
    target.isActive = true;
    await target.save();
    await User.updateMany(
      { role: 'superAdmin', _id: { $ne: target._id } },
      { $set: { role: 'warehouseManager' } }
    );
  }

  await User.updateMany(
    { role: 'admin', _id: { $ne: target?._id } },
    { $set: { role: 'warehouseManager' } }
  );
  await User.syncIndexes();
}
if (require.main === module) {
  start().catch(error => { console.error(error); process.exit(1); });
}

module.exports = app;
