const mongoose = require('mongoose');

const goodsReceiptSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    grnNumber: { type: String, required: true, trim: true },
    vendorName: { type: String, required: true, trim: true },
    poReference: { type: String, default: '', trim: true },
    warehouseName: { type: String, default: 'Main Warehouse', trim: true },
    items: [
      {
        name: { type: String, required: true, trim: true },
        sku: { type: String, default: '', trim: true },
        orderedQty: { type: Number, default: 0, min: 0 },
        receivedQty: { type: Number, required: true, min: 0 },
        rate: { type: Number, default: 0, min: 0 },
        amount: { type: Number, default: 0, min: 0 },
      },
    ],
    totalValue: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['received', 'inspected', 'partial'], default: 'received' },
    receivedAt: { type: Date, default: Date.now },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GoodsReceipt', goodsReceiptSchema);
