const mongoose = require('mongoose');

const challanItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  hsnSac: { type: String, default: '', trim: true },
  quantity: { type: Number, required: true, min: 0 },
  unit: { type: String, default: 'NOS', trim: true },
  rate: { type: Number, default: 0, min: 0 },
  amount: { type: Number, default: 0 },
});

const deliveryChallanSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    challanNumber: { type: String, required: true, trim: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    recipientName: { type: String, required: true, trim: true },
    recipientGstin: { type: String, default: '', trim: true, uppercase: true },
    deliveryAddress: { type: String, default: '', trim: true },
    challanDate: { type: Date, default: Date.now },
    transporterName: { type: String, default: '', trim: true },
    vehicleNumber: { type: String, default: '', trim: true, uppercase: true },
    lrNumber: { type: String, default: '', trim: true },
    eWayBillNumber: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['packed', 'dispatched', 'in_transit', 'delivered', 'cancelled'],
      default: 'packed',
      index: true,
    },
    items: [challanItemSchema],
    totalValue: { type: Number, default: 0 },
    convertedInvoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DeliveryChallan', deliveryChallanSchema);
