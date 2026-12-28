const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      lowercase: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    logo: {
      type: String,
      default: '',
    },
    industry: {
      type: String,
      default: 'general',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    upiId: {
      type: String,
      default: '', // e.g. 'company@okaxis' or 'merchant@upi' for QR generation
      trim: true,
    },
    upiName: {
      type: String,
      default: '', // Payee name for UPI
      trim: true,
    },
    subscription: {
      plan: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'SubscriptionPlan',
      },
      planSlug: {
        type: String,
        default: 'starter',
      },
      status: {
        type: String,
        enum: ['trial', 'active', 'past_due', 'canceled', 'expired'],
        default: 'trial',
      },
      billingCycle: {
        type: String,
        enum: ['monthly', 'yearly'],
        default: 'monthly',
      },
      trialEndsAt: {
        type: Date,
        default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14-day free trial
      },
      currentPeriodStart: {
        type: Date,
        default: Date.now,
      },
      currentPeriodEnd: {
        type: Date,
        default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      allowedSuites: [
        {
          type: String,
          default: 'all',
        },
      ],
      lastPaymentOrderId: {
        type: String,
        default: '',
      },
      lastReminderType: {
        type: String,
        default: '',
      },
      lastReminderSentAt: {
        type: Date,
        default: null,
      },
      graceDays: {
        type: Number,
        default: 3,
      },
    },
    customDomain: {
      domain: { type: String, default: '', trim: true, lowercase: true },
      verificationToken: { type: String, default: '' },
      status: { type: String, enum: ['unconfigured', 'pending_dns', 'verified'], default: 'unconfigured' },
      updatedAt: { type: Date, default: null },
    },
    ssoConfig: {
      enabled: { type: Boolean, default: false },
      provider: { type: String, enum: ['google', 'microsoft', 'saml'], default: 'google' },
      allowedDomain: { type: String, default: '', trim: true, lowercase: true },
      clientId: { type: String, default: '', trim: true },
      enforceSso: { type: Boolean, default: false },
      updatedAt: { type: Date, default: null },
    },
    addonOrders: [
      {
        packId: { type: String, required: true },
        label: { type: String, required: true },
        quantity: { type: Number, default: 1 },
        amount: { type: Number, default: 0 },
        status: { type: String, enum: ['requested', 'approved', 'active', 'cancelled'], default: 'requested' },
        requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        requestedAt: { type: Date, default: Date.now },
      },
    ],
    address: {
      street: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      postalCode: { type: String, default: '' },
      country: { type: String, default: 'India' },
    },
    gstin: {
      type: String,
      default: '',
      trim: true,
    },
    pan: {
      type: String,
      default: '',
      trim: true,
    },
    cin: {
      type: String,
      default: '',
      trim: true,
    },
    website: {
      type: String,
      default: '',
      trim: true,
    },
    stateName: {
      type: String,
      default: '',
      trim: true,
    },
    stateCode: {
      type: String,
      default: '',
      trim: true,
    },
    bankDetails: {
      bankName: { type: String, default: '', trim: true },
      branch: { type: String, default: '', trim: true },
      accountNumber: { type: String, default: '', trim: true },
      ifscCode: { type: String, default: '', trim: true },
    },
    branding: {
      brandColor: { type: String, default: '#6366f1' },
      accentColor: { type: String, default: '#8b5cf6' },
      logo: { type: String, default: '' },
      favicon: { type: String, default: '' },
      companyDisplayName: { type: String, default: '' },
      tagline: { type: String, default: '' },
      supportEmail: { type: String, default: '' },
      supportPhone: { type: String, default: '' },
      customDomain: { type: String, default: '' },
      invoiceHeaderNote: { type: String, default: 'Thank you for your business!' },
      invoiceFooterTerms: { type: String, default: 'Payment is due within 15 days of invoice date. All disputes subject to local jurisdiction.' },
      signatureUrl: { type: String, default: '' },
      signatoryName: { type: String, default: '' },
      declarationText: { type: String, default: 'Certified that Particulars given above are true & correct under GST Act 2017 and amount indicated represent the price actually charged and that there is no flow of additional consideration directly or indirectly from buyer.' },
      jurisdiction: { type: String, default: '' },
    },
    aiCalling: {
      enabled: { type: Boolean, default: false },
      provider: { type: String, enum: ['bolna', 'retell', 'vapi', 'simulator'], default: 'bolna' },
      apiKey: { type: String, default: '', trim: true },
      agentId: { type: String, default: '', trim: true },
      fromNumber: { type: String, default: '', trim: true },
      webhookSecret: { type: String, default: '', trim: true },
      autoCallNewLeads: { type: Boolean, default: false },
      defaultLanguage: { type: String, default: 'hi-IN', trim: true },
      systemScript: {
        type: String,
        default: 'Namaste {name} ji, main {company} ki taraf se baat kar raha hoon. Aapne hamari service me interest dikhaya tha. Kya abhi 2 minute baat karne ka sahi samay hai?',
        trim: true,
      },
      autoWhatsAppAfterCall: { type: Boolean, default: false },
      whatsappInterestedTemplate: {
        type: String,
        default: 'Namaste {name} ji! {company} se baat karne ke liye dhanyavaad. Aapka callback {callback} par schedule ho gaya hai. Koi query ho toh yahin reply karein.',
        trim: true,
      },
      whatsappNoAnswerTemplate: {
        type: String,
        default: 'Namaste {name} ji, humne {company} se aapko call try kiya tha par connect nahi ho paaya. Kripya batayein ki aapko kis time call karein?',
        trim: true,
      },
      autoRetryEnabled: { type: Boolean, default: false },
      maxRetryAttempts: { type: Number, default: 2, min: 1, max: 5 },
      retryDelayMinutes: { type: Number, default: 60, min: 10, max: 1440 },
      dndStartHour: { type: Number, default: 21, min: 18, max: 23 },
      dndEndHour: { type: Number, default: 9, min: 6, max: 12 },
    },
    leadRouting: {
      roundRobinEnabled: { type: Boolean, default: false },
      lastAssignedIndex: { type: Number, default: -1 },
      duplicateGuardEnabled: { type: Boolean, default: true },
      autoCallExternalLeads: { type: Boolean, default: false },
      externalWebhookSecret: { type: String, default: '', trim: true },
      slaAutoReassignEnabled: { type: Boolean, default: false },
      slaHours: { type: Number, default: 4, min: 1, max: 72 },
    },
    onboardingChecklistDismissed: {
      type: Boolean,
      default: false,
    },
    securitySettings: {
      maskLeadContactForReps: { type: Boolean, default: false },
      disableCsvExportForReps: { type: Boolean, default: false },
      enforce2FAForAdmins: { type: Boolean, default: false },
      sessionTimeoutMinutes: { type: Number, default: 10080, min: 15, max: 43200 },
    },
    briefingSettings: {
      enabled: { type: Boolean, default: false },
      sendHourIst: { type: Number, default: 9, min: 6, max: 22 },
      recipientEmails: { type: [String], default: [] },
      lastSentAt: { type: Date, default: null },
    },
    paymentRecoverySettings: {
      autoDripEnabled: { type: Boolean, default: false },
      daysBeforeDue: { type: Number, default: 3, min: 1, max: 14 },
      overdueFollowUpDays: { type: Number, default: 3, min: 1, max: 30 },
      lastRunAt: { type: Date, default: null },
    },
    deletionRequest: {
      status: { type: String, enum: ['none', 'pending', 'cancelled', 'completed'], default: 'none' },
      reason: { type: String, default: '', maxlength: 500 },
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      requestedAt: { type: Date, default: null },
    },
    widgetSettings: {
      enabled: { type: Boolean, default: true },
      title: { type: String, default: 'Chat with Us', maxlength: 80 },
      greeting: { type: String, default: 'Namaste! Share your details and our team will call you back shortly.', maxlength: 240 },
      primaryColor: { type: String, default: '#4f46e5', maxlength: 20 },
      whatsappNumber: { type: String, default: '', maxlength: 30 },
    },
    smtpConfig: {
      enabled: { type: Boolean, default: false },
      host: { type: String, default: '', trim: true },
      port: { type: Number, default: 587 },
      secure: { type: Boolean, default: false },
      user: { type: String, default: '', trim: true },
      passEncrypted: { type: String, default: '', select: false },
      fromName: { type: String, default: '', trim: true },
      fromEmail: { type: String, default: '', trim: true },
    },
    apiKeys: [
      {
        name: { type: String, required: true, trim: true },
        keyPrefix: { type: String, required: true },
        keyHash: { type: String, required: true, select: false },
        scopes: { type: [String], default: ['leads:write', 'leads:read'] },
        isActive: { type: Boolean, default: true },
        lastUsedAt: { type: Date, default: null },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Company', companySchema);

