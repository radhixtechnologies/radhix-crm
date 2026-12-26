const mongoose = require('mongoose');

const landingPageSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    title: { type: String, required: true, trim: true },
    headline: { type: String, default: '' },
    subheadline: { type: String, default: '' },
    template: {
      type: String,
      enum: ['real_estate', 'agency', 'clinic', 'coaching', 'general'],
      default: 'general',
    },
    ctaText: { type: String, default: 'Request Free Callback' },
    primaryColor: { type: String, default: '#4f46e5' },
    features: [{ type: String }],
    thankYouMessage: { type: String, default: 'Thank you! Our team will contact you shortly.' },
    isPublished: { type: Boolean, default: true },
    viewsCount: { type: Number, default: 0 },
    leadsCount: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LandingPage', landingPageSchema);
