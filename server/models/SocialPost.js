const mongoose = require('mongoose');

const socialPostSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    title: { type: String, required: true, trim: true },
    platform: { type: String, enum: ['instagram', 'linkedin', 'facebook', 'youtube', 'x'], default: 'instagram' },
    campaignTag: { type: String, default: '', trim: true },
    caption: { type: String, required: true, trim: true },
    hashtags: { type: String, default: '', trim: true },
    mediaUrl: { type: String, default: '', trim: true },
    scheduledFor: { type: Date, required: true, default: Date.now },
    status: { type: String, enum: ['draft', 'approved', 'scheduled', 'published'], default: 'draft', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SocialPost', socialPostSchema);
