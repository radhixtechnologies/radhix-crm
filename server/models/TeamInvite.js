const mongoose = require('mongoose');

const teamInviteSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      default: '',
    },
    roleSlug: {
      type: String,
      enum: [
        'employee',
        'sales_employee',
        'hrm_employee',
        'finance_employee',
        'operations_employee',
        'sales_manager',
        'hrm_manager',
        'admin',
      ],
      default: 'sales_employee',
    },
    department: {
      type: String,
      enum: ['IT', 'HR', 'Finance', 'Sales', 'Management', 'Operations'],
      default: 'Sales',
    },
    designation: {
      type: String,
      trim: true,
      default: '',
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'revoked', 'expired'],
      default: 'pending',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TeamInvite', teamInviteSchema);
