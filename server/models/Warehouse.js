const mongoose = require('mongoose');

const warehouseSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    city: { type: String, default: '' },
    managerName: { type: String, default: '' },
    capacityUnits: { type: Number, default: 1000 },
    currentStockUnits: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Warehouse', warehouseSchema);
