const mongoose = require('mongoose');

const followUpSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['lead', 'client', 'deal'],
    required: true,
  },
  relatedId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
  scheduledDate: {
    type: Date,
    required: true,
  },
  scheduledTime: {
    type: String,
    default: '',
  },
  typeOfFollowUp: {
    type: String,
    enum: ['call', 'email', 'meeting', 'task', 'other'],
    default: 'call',
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'cancelled', 'overdue'],
    default: 'pending',
  },
  completedAt: {
    type: Date,
    default: null,
  },
  reminderSent: {
    type: Boolean,
    default: false,
  },
  reminderSentAt: {
    type: Date,
    default: null,
  },
  overdueNotified: {
    type: Boolean,
    default: false,
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    default: null,
    index: true,
  },
  outcome: {
    type: String,
    default: '',
  },
  nextFollowUp: {
    type: Date,
    default: null,
  },
  nextFollowUpTime: {
    type: String,
    default: '',
  },
  isDemoData: {
    type: Boolean,
    default: false,
    index: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

followUpSchema.index({ status: 1, scheduledDate: 1, reminderSent: 1 });
followUpSchema.index({ assignedTo: 1, status: 1, scheduledDate: 1 });
followUpSchema.index({ type: 1, relatedId: 1 });

module.exports = mongoose.model('FollowUp', followUpSchema);

















