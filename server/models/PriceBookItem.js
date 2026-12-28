const mongoose = require('mongoose');

const priceBookItemSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    sku: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'General', trim: true },
    hsnSac: { type: String, default: '998314', trim: true },
    taxRate: { type: Number, default: 18, min: 0, max: 50 },
    retailPrice: { type: Number, default: 0, min: 0 },
    wholesalePrice: { type: Number, default: 0, min: 0 },
    distributorPrice: { type: Number, default: 0, min: 0 },
    maxDiscountPercent: { type: Number, default: 10, min: 0, max: 80 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PriceBookItem', priceBookItemSchema);
