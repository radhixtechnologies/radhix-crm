const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6, select: false },
  role: { type: String, default: 'employee' },
  modulesAccess: { type: mongoose.Schema.Types.Mixed, default: {} },
  permissionOverrides: {
    permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
    functions: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  department: { type: String, default: '' },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
  avatar: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  mustChangePassword: { type: Boolean, default: false },
  resetPasswordToken: { type: String, select: false },
  resetPasswordExpire: { type: Date, select: false },
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = function (password) {
  return bcrypt.compare(password, this.password);
};

module.exports = mongoose.model('User', userSchema);
