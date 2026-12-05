const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  sku: { type: String, required: true, unique: true, trim: true },
  description: { type: String, default: '' },
  category: { type: String, default: 'other' },
  status: { type: String, enum: ['active', 'inactive', 'draft'], default: 'active' },
  unitPrice: { type: Number, default: 0 },
  costPrice: { type: Number, default: 0 },
  stockQuantity: { type: Number, default: 0 },
  minStockLevel: { type: Number, default: 0 },
  unit: { type: String, default: 'piece' },
  image: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  stockLogs: [
    {
      type: { type: String, enum: ['in', 'out'] },
      quantity: Number,
      notes: String,
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      updatedAt: { type: Date, default: Date.now },
    },
  ],
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('Product', productSchema);