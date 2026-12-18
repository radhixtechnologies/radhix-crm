const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: ['info', 'success', 'warning', 'error', 'reminder', 'task', 'leave', 'invoice', 'attendance', 'appraisal', 'payroll', 'document', 'asset'],
    default: 'info',
  },
  relatedEntity: {
    entityType: String,
    entityId: mongoose.Schema.Types.ObjectId,
  },
  actionUrl: {
    type: String, // URL to navigate when clicked
  },
  isRead: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

notificationSchema.index({ user: 1, isRead: 1 });
notificationSchema.index({ user: 1, createdAt: -1 });

notificationSchema.pre('save', function () { this.$locals.fresh = this.isNew; });
notificationSchema.post('save', function (doc) {
  if (doc.$locals.fresh && !doc.isRead && process.env.PUSH_PUBLIC_KEY) {
    require('../services/browserPush').deliver(doc.user).catch(() => console.warn('Browser push unavailable'));
  }
});

notificationSchema.post('insertMany', function (docs) {
  if (!process.env.PUSH_PUBLIC_KEY) return;
  const owners = new Set(docs.filter(doc => !doc.isRead).map(doc => String(doc.user)));
  const { deliver } = require('../services/browserPush');
  (async () => { for (const owner of owners) await deliver(owner); })()
    .catch(() => console.warn('Batch browser push unavailable'));
});

module.exports = mongoose.model('Notification', notificationSchema);

