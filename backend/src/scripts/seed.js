require('dotenv').config();
const connectDB = require('../config/db');
const User = require('../models/User');

const accounts = [
  { name: 'System Admin', email: 'admin@stockflow.com', password: 'Admin@123', role: 'admin', phone: '0300-0000001' },
  { name: 'Warehouse Manager', email: 'manager@stockflow.com', password: 'Manager@123', role: 'warehouseManager', phone: '0300-0000002' },
  { name: 'Inventory Supplier', email: 'supplier@stockflow.com', password: 'Supplier@123', role: 'supplier', phone: '0300-0000003' },
  { name: 'Sales Representative', email: 'sales@stockflow.com', password: 'Sales@123', role: 'salesRepresentative', phone: '0300-0000004' }
];

const seed = async () => {
  await connectDB();
  for (const account of accounts) {
    const existing = await User.findOne({ email: account.email }).select('+password');
    if (existing) {
      existing.name = account.name;
      existing.phone = account.phone;
      existing.role = account.role;
      existing.password = account.password;
      await existing.save();
    } else {
      await User.create(account);
    }
  }
  console.log('Demo accounts created or updated.');
  process.exit(0);
};

seed().catch(error => {
  console.error(error);
  process.exit(1);
});
