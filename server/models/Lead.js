const mongoose = require('mongoose');

const leadSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    default: '',
  },
  phone: {
    type: String,
    default: '',
  },
  company: {
    type: String,
    default: '',
  },
  industry: {
    type: String,
    default: '',
  },
  service: {
    type: String,
    default: '',
    trim: true,
  },
  budgetRange: {
    type: String,
    default: '',
    trim: true,
  },
  timeline: {
    type: String,
    default: '',
    trim: true,
  },
  projectDetails: {
    type: String,
    default: '',
    trim: true,
  },
  formAnswers: [
    {
      key: { type: String, default: '' },
      label: { type: String, default: '' },
      value: { type: String, default: '' },
    },
  ],
  isInstituteInquiry: {
    type: Boolean,
    default: false,
  },
  courseInterested: {
    type: String,
    default: '',
    trim: true,
  },
  preferredBatch: {
    type: String,
    default: '',
    trim: true,
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    default: null,
  },
  batch: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Batch',
    default: null,
  },
  educationLevel: {
    type: String,
    default: '',
    trim: true,
  },
  companySize: {
    type: String,
    enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'],
    default: '1-10',
  },
  source: {
    type: String,
    enum: ['website', 'referral', 'social-media', 'email', 'phone', 'campaign', 'meta', 'indiamart', 'justdial', 'tradeindia', 'webhook', 'api', 'freelancer', 'other'],
    default: 'website',
  },
  metaLeadId: {
    type: String,
    unique: true,
    sparse: true,
  },
  metaAttribution: {
    pageId: String,
    formId: String,
    campaignId: String,
    campaignName: String,
    adId: String,
    adName: String,
    adsetId: String,
    adsetName: String,
    platform: String,
  },
  // Campaign tracking
  campaign: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Campaign',
    default: null,
  },
  status: {
    type: String,
    enum: ['new', 'contacted', 'qualified', 'converted', 'lost'],
    default: 'new',
  },
  // Lead Temperature - User-friendly categorization
  leadTemperature: {
    type: String,
    enum: ['cold', 'warm', 'hot', 'qualified'],
    default: 'cold',
  },
  qualificationScore: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },
  value: {
    type: Number,
    default: 0,
    min: 0,
  },
  currency: {
    type: String,
    enum: ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD'],
    default: 'INR',
  },
  probability: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
  },
  // Tags for categorization
  tags: [String],
  // Last activity tracking
  lastActivityDate: {
    type: Date,
    default: null,
  },
  reInquiryCount: {
    type: Number,
    default: 0,
  },
  lastInquiryAt: {
    type: Date,
    default: null,
  },
  slaEscalatedAt: {
    type: Date,
    default: null,
  },
  isDemoData: {
    type: Boolean,
    default: false,
    index: true,
  },
  notes: [
    {
      content: String,
      remarkType: {
        type: String,
        enum: ['remark', 'call', 'whatsapp', 'email', 'meeting', 'status_change', 'followup'],
        default: 'remark',
      },
      outcome: {
        type: String,
        default: '',
      },
      nextFollowUpDate: {
        type: Date,
        default: null,
      },
      nextFollowUpTime: {
        type: String,
        default: '',
      },
      statusSnapshot: {
        type: String,
        default: '',
      },
      temperatureSnapshot: {
        type: String,
        default: '',
      },
      addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
      addedByEmployeeName: {
        type: String,
        default: '',
      },
      addedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  communicationHistory: [
    {
      type: {
        type: String,
        enum: ['call', 'email', 'meeting', 'note', 'whatsapp'],
      },
      description: String,
      outcome: String,
      notes: String,
      duration: Number,
      direction: String,
      date: Date,
      addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    },
  ],
  documents: [
    {
      name: String,
      url: String,
      uploadedAt: {
        type: Date,
        default: Date.now,
      },
      uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    },
  ],
  followUpDate: {
    type: Date,
    default: null,
  },
  followUpTime: {
    type: String,
    default: '',
  },
  lastRemark: {
    content: { type: String, default: '' },
    remarkType: { type: String, default: 'remark' },
    outcome: { type: String, default: '' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    addedByName: { type: String, default: '' },
    addedAt: { type: Date, default: null },
    nextFollowUpDate: { type: Date, default: null },
    nextFollowUpTime: { type: String, default: '' },
  },
  convertedToClient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    default: null,
  },
  convertedToDeal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Deal',
    default: null,
  },
  freelancerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Freelancer',
    default: null,
    index: true,
  },
  freelancerCommissionStatus: {
    type: String,
    enum: ['none', 'pending_approval', 'approved', 'rejected'],
    default: 'none',
  },
  freelancerCommissionAmount: {
    type: Number,
    default: 0,
  },
  freelancerApprovedAt: {
    type: Date,
    default: null,
  },
  freelancerApprovedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  // Contact conversion tracking
  convertedToContact: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Contact',
    default: null,
  },
  // Student conversion tracking for institute inquiries
  convertedToStudent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    default: null,
  },
  conversionDate: {
    type: Date,
    default: null,
  },
  // Read-only flag for converted leads
  isReadOnly: {
    type: Boolean,
    default: false,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  customFields: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  tenantCompany: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    index: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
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


// Indexes for performance
leadSchema.index({ email: 1 });
leadSchema.index({ status: 1 });
leadSchema.index({ isDeleted: 1 });
leadSchema.index({ assignedTo: 1, status: 1 });
leadSchema.index({ campaign: 1 });
leadSchema.index({ createdAt: -1 });
leadSchema.index({ leadTemperature: 1 });
leadSchema.index({ isInstituteInquiry: 1, createdAt: -1 });
leadSchema.index({ tenantCompany: 1, isDeleted: 1, createdAt: -1 });
leadSchema.index({ tenantCompany: 1, status: 1 });
leadSchema.index({ followUpDate: 1, status: 1 });


// Pre-save middleware
leadSchema.pre('save', function (next) {
  this.updatedAt = Date.now();

  // Auto-calculate qualificationScore based on leadTemperature
  if (this.leadTemperature) {
    this.qualificationScore = scoreTemperature(this.leadTemperature);
  }

  next();
});

function scoreTemperature(value) {
  return { cold: 25, warm: 50, hot: 75, qualified: 100 }[value] || 0;
}
leadSchema.statics.scoreTemperature = scoreTemperature;
module.exports = mongoose.model('Lead', leadSchema);
