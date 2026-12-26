const mongoose = require('mongoose');

const kbArticleSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    slug: { type: String, required: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, default: 'Getting Started', trim: true },
    summary: { type: String, default: '', trim: true, maxlength: 400 },
    content: { type: String, required: true },
    tags: [{ type: String, trim: true }],
    isPublished: { type: Boolean, default: true, index: true },
    views: { type: Number, default: 0 },
    helpfulYes: { type: Number, default: 0 },
    helpfulNo: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

kbArticleSchema.index({ company: 1, slug: 1 }, { unique: true });

module.exports = mongoose.model('KbArticle', kbArticleSchema);
