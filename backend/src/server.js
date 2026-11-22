
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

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

let dbConnectionPromise = null;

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

// Middleware
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: true
}));

app.use(express.json({ limit: '2mb' }));

// Root
app.get('/', (req, res) => {
  res.json({
    name: 'StockFlow API',
    status: 'running',
    health: '/api/health'
  });
});

// Database connection middleware
app.use(async (req, res, next) => {
  if (req.method === 'OPTIONS') return next();

  try {
    await ensureDatabaseConnection();
    next();
  } catch (error) {
    next(error);
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// API Routes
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
app.use('/api/purchase-orders', require('./routes/purchaseOrderRoutes'));
app.use('/api/stock-audits', require('./routes/stockAuditRoutes'));
app.use('/api/forecasts', require('./routes/forecastRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));

// Error handler (must be last)
app.use(errorHandler);

// Start server
const start = async () => {
  await ensureDatabaseConnection();

  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

if (require.main === module) {
  start().catch(error => {
    console.error('Server startup failed:', error);
    process.exit(1);
  });
}

module.exports = app;
