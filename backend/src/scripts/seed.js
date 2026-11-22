require('dotenv').config();
const connectDB = require('../config/db');
const User = require('../models/User');

// Explicit, one-time bootstrap only. This script never creates demo users,
// changes an existing user's role, or resets an existing password.
const seedSuperAdmin = async () => {
  if (process.env.ALLOW_ADMIN_SEED !== 'true') {
    throw new Error('Admin seeding is disabled. Set ALLOW_ADMIN_SEED=true only for an intentional one-time setup.');
  }

  const { SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_ADMIN_PHONE = '' } = process.env;
  if (!SEED_ADMIN_NAME || !SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD) {
    throw new Error('SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD are required.');
  }
  if (SEED_ADMIN_PASSWORD.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters long.');
  }

  await connectDB();
  const existingSuperAdmin = await User.findOne({ role: 'superAdmin' }).select('_id email');
  if (existingSuperAdmin) {
    throw new Error(`A Super Admin already exists (${existingSuperAdmin.email}). No account was changed.`);
  }

  const email = SEED_ADMIN_EMAIL.trim().toLowerCase();
  const existingEmail = await User.findOne({ email }).select('_id role');
  if (existingEmail) {
    throw new Error('The requested admin email is already registered under another account. No account was changed.');
  }

  const admin = await User.create({
    name: SEED_ADMIN_NAME.trim(),
    email,
    password: SEED_ADMIN_PASSWORD,
    phone: SEED_ADMIN_PHONE.trim(),
    role: 'superAdmin',
    isActive: true
  });
  console.log(`Initial Super Admin created: ${admin.email}`);
};

seedSuperAdmin()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(`Admin setup stopped: ${error.message}`);
    process.exit(1);
  });
