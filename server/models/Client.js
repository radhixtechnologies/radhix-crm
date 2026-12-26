const mongoose = require('mongoose');

const clientSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    default: '',
  },
  phone: {
    type: String,
    default: '',
  },
  company: {
    type: String,
    default: '',
  },
  gstin: {
    type: String,
    default: '',
    trim: true,
  },
  pan: {
    type: String,
    default: '',
    trim: true,
  },
  stateCode: {
    type: String,
    default: '',
    trim: true,
  },
  industry: {
    type: String,
    default: '',
  },
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String,
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'prospect'],
    default: 'active',
  },
  totalRevenue: {
    type: Number,
    default: 0,
  },
  customFields: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  tenantCompany: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    default: null,
    index: true,
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    index: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },
  contacts: [
    {
      name: String,
      email: String,
      phone: String,
      designation: String,
      isPrimary: {
        type: Boolean,
        default: false,
      },
    },
  ],
  notes: [
    {
      content: String,
      addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
      addedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  documents: [
    {
      name: String,
      url: String,
      type: String,
      size: { type: Number, default: 0 },
      category: { type: String, default: 'general' },
      uploadedAt: {
        type: Date,
        default: Date.now,
      },
      uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    },
  ],
  assets: [
    {
      name: { type: String, required: true, trim: true },
      category: {
        type: String,
        enum: ['domain', 'hosting', 'website', 'app', 'software', 'license', 'design', 'credentials', 'hardware', 'other'],
        default: 'other',
      },
      identifier: { type: String, default: '', trim: true },
      status: {
        type: String,
        enum: ['active', 'pending', 'delivered', 'expiring', 'expired', 'retired'],
        default: 'active',
      },
      value: { type: Number, default: 0 },
      deliveredAt: { type: Date, default: null },
      renewalDate: { type: Date, default: null },
      notes: { type: String, default: '' },
      lastReminderBucket: { type: String, default: '' },
      lastReminderSentAt: { type: Date, default: null },
      addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      createdAt: { type: Date, default: Date.now },
      updatedAt: { type: Date, default: Date.now },
    },
  ],
  linkedDeals: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deal',
    },
  ],
  portalToken: {
    type: String,
    default: null,
    index: { sparse: true, unique: true },
  },
  portalEnabled: {
    type: Boolean,
    default: false,
  },
  portalExpiresAt: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  isDemoData: {
    type: Boolean,
    default: false,
    index: true,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// ═══════════════════════════════════════════════════════
// CASCADE DELETE PROTECTION
// ═══════════════════════════════════════════════════════
clientSchema.pre('deleteOne', { document: true, query: false }, async function() {
  if (this._forceDelete) return;

  const Deal = require('./Deal');

  // Check for active non-deleted open deals
  const activeDeals = await Deal.countDocuments({
    client: this._id,
    status: 'open',
    isDeleted: { $ne: true },
  });

  if (activeDeals > 0) {
    const error = new Error(
      `Cannot delete client "${this.name}". There are ${activeDeals} active deal(s) associated with this client. Please close or reassign the deals first.`
    );
    error.statusCode = 400;
    error.code = 'ACTIVE_DEALS_EXIST';
    error.activeDealsCount = activeDeals;
    throw error;
  }

  const totalDeals = await Deal.countDocuments({ client: this._id, isDeleted: { $ne: true } });
  if (totalDeals > 0) {
    console.log(`⚠️ Warning: Deleting client with ${totalDeals} historical deal(s)`);
  }
});

module.exports = mongoose.model('Client', clientSchema);

