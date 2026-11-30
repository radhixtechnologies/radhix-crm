const mongoose = require('mongoose');

const whatsAppMessageSchema = new mongoose.Schema(
  {
    tenantCompany: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    phoneDigits: {
      type: String,
      required: true,
      index: true,
    },
    displayPhone: {
      type: String,
      default: '',
    },
    contactName: {
      type: String,
      default: '',
    },
    direction: {
      type: String,
      enum: ['inbound', 'outbound'],
      required: true,
    },
    body: {
      type: String,
      required: true,
    },
    waMessageId: {
      type: String,
      default: '',
      index: true,
    },
    status: {
      type: String,
      enum: ['received', 'sent', 'simulated', 'delivered', 'read', 'failed'],
      default: 'sent',
    },
    senderUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    isReadByTeam: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

whatsAppMessageSchema.index({ tenantCompany: 1, phoneDigits: 1, createdAt: 1 });
whatsAppMessageSchema.index({ createdAt: -1 });

module.exports = mongoose.model('WhatsAppMessage', whatsAppMessageSchema);
