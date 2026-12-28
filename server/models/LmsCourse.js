const mongoose = require('mongoose');

const lmsQuestionSchema = new mongoose.Schema({
  prompt: { type: String, required: true, trim: true },
  options: [{ type: String, required: true, trim: true }],
  correctIndex: { type: Number, required: true, min: 0 },
});

const lmsCourseSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, default: 'Onboarding', trim: true },
    summary: { type: String, default: '', trim: true },
    content: { type: String, default: '' },
    videoUrl: { type: String, default: '', trim: true },
    passingPercent: { type: Number, default: 60, min: 10, max: 100 },
    questions: [lmsQuestionSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LmsCourse', lmsCourseSchema);
