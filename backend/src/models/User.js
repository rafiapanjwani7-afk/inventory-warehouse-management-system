const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6, select: false },
  phone: { type: String, trim: true },
  role: { type: String, enum: ['superAdmin', 'warehouseManager', 'supplier', 'salesRepresentative'], default: 'salesRepresentative' },
  isActive: { type: Boolean, default: true },
  assignedWarehouses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' }],
  applicationStatus: { type: String, enum: ['pending', 'approved', 'rejected'] },
  image: String,
  imageFileId: String,
  city: { type: String, trim: true, maxlength: 100 },
  experience: { type: String, trim: true, maxlength: 1000 },
  companyName: { type: String, trim: true, maxlength: 120 },
  address: { type: String, trim: true, maxlength: 500 },
  productCategories: [{ type: String, trim: true, maxlength: 80 }],
  businessDetails: { type: String, trim: true, maxlength: 2000 }
}, { timestamps: true });

userSchema.index(
  { role: 1 },
  { unique: true, partialFilterExpression: { role: 'superAdmin' }, name: 'unique_super_admin' }
);

userSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function(password) {
  return bcrypt.compare(password, this.password);
};

module.exports = mongoose.model('User', userSchema);
