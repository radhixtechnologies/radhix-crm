const mongoose = require('mongoose');
const EmailTemplate = require('../models/EmailTemplate');
const EmailTrackingEvent = require('../models/EmailTrackingEvent');
const Email = require('../models/Email');
const ResellerAccount = require('../models/ResellerAccount');
const Deal = require('../models/Deal');
const Invoice = require('../models/Invoice');
const Ticket = require('../models/Ticket');
const PriceBookItem = require('../models/PriceBookItem');
const KbArticle = require('../models/KbArticle');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { getTenantCompanyId, isSuperAdminUser } = require('../utils/tenantHelper');
const {
  isSafeTrackingRedirectUrl,
  buildEmailTrackingPixel,
  evaluateQuoteDiscountGuard,
  detectDealRisks,
  computeResellerSummary,
  renderEmailBlocksToHtml,
} = require('../utils/launchIntel');
const { matchKbArticle, formatKbReply } = require('../utils/kbBot');
const { buildMetaCapiPayload, buildGoogleAdsPayload } = require('../utils/conversionApi');

const requireTenant = async (req, res) => {
  const companyId = await getTenantCompanyId(req.user);
  if (!companyId && !isSuperAdminUser(req.user)) {
    res.status(403).json({ success: false, message: 'Workspace company context required' });
    return null;
  }
  return companyId || null;
};

// ---------------- PUBLIC EMAIL TRACKING ----------------
exports.trackEmailOpen = async (req, res) => {
  const pixel = buildEmailTrackingPixel();
  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  try {
    const { emailId } = req.params;
    if (mongoose.isValidObjectId(emailId)) {
      const emailDoc = await Email.findById(emailId).select('_id company').lean();
      if (emailDoc) {
        await EmailTrackingEvent.create({
          company: emailDoc.company || null,
          email: emailDoc._id,
          type: 'open',
          recipientKey: String(req.query.r || '').slice(0, 120),
          userAgent: String(req.get('user-agent') || '').slice(0, 300),
        });
        await Email.updateOne({ _id: emailDoc._id }, { $inc: { 'metrics.opened': 1 } });
      }
    }
  } catch (err) {
    console.warn('Email open tracking warning:', err.message);
  }
  return res.status(200).send(pixel);
};

exports.trackEmailClick = async (req, res) => {
  const targetUrl = String(req.query.u || '');
  if (!isSafeTrackingRedirectUrl(targetUrl)) {
    return res.status(400).json({ success: false, message: 'Invalid redirect URL' });
  }
  try {
    const { emailId } = req.params;
    if (mongoose.isValidObjectId(emailId)) {
      const emailDoc = await Email.findById(emailId).select('_id company').lean();
      if (emailDoc) {
        await EmailTrackingEvent.create({
          company: emailDoc.company || null,
          email: emailDoc._id,
          type: 'click',
          recipientKey: String(req.query.r || '').slice(0, 120),
          targetUrl: targetUrl.slice(0, 1000),
          userAgent: String(req.get('user-agent') || '').slice(0, 300),
        });
        await Email.updateOne({ _id: emailDoc._id }, { $inc: { 'metrics.clicked': 1 } });
      }
    }
  } catch (err) {
    console.warn('Email click tracking warning:', err.message);
  }
  return res.redirect(302, targetUrl);
};

// ---------------- EMAIL TEMPLATES ----------------
exports.listEmailTemplates = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (companyId === null && !isSuperAdminUser(req.user)) return;
    const filter = companyId ? { company: companyId } : {};
    const templates = await EmailTemplate.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: templates });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createEmailTemplate = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company required to create email template' });
    }
    const { name, category = 'custom', subject, blocks = [] } = req.body || {};
    if (!name || !subject) {
      return res.status(400).json({ success: false, message: 'Template name and subject are required' });
    }
    const safeBlocks = Array.isArray(blocks) ? blocks.slice(0, 30) : [];
    const html = renderEmailBlocksToHtml(safeBlocks);
    const created = await EmailTemplate.create({
      company: companyId,
      name: String(name).trim(),
      category,
      subject: String(subject).trim(),
      blocks: safeBlocks,
      html,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: created, message: 'Email template saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteEmailTemplate = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (companyId === null && !isSuperAdminUser(req.user)) return;
    const filter = { _id: req.params.id, ...(companyId ? { company: companyId } : {}) };
    const deleted = await EmailTemplate.findOneAndDelete(filter);
    if (!deleted) return res.status(404).json({ success: false, message: 'Template not found' });
    res.json({ success: true, message: 'Template deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getEmailTrackingStats = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (companyId === null && !isSuperAdminUser(req.user)) return;
    const filter = { email: req.params.emailId, ...(companyId ? { company: companyId } : {}) };
    const events = await EmailTrackingEvent.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    const opens = events.filter((e) => e.type === 'open').length;
    const clicks = events.filter((e) => e.type === 'click').length;
    res.json({ success: true, data: { opens, clicks, events } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------- RESELLER / AGENCY PORTAL ----------------
exports.getResellerAccount = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (!companyId) {
      return res.json({
        success: true,
        data: {
          account: { agencyName: 'Radhix Reseller Network', brandColor: '#4f46e5', seatPool: 100, marginPercent: 25, subTenants: [] },
          summary: computeResellerSummary({ subTenants: [], seatPool: 100, marginPercent: 25 }),
        },
      });
    }
    let account = await ResellerAccount.findOne({ company: companyId }).lean();
    if (!account) {
      account = {
        company: companyId,
        agencyName: req.user.company?.name || 'Agency Workspace',
        brandColor: '#4f46e5',
        customDomain: '',
        seatPool: 50,
        marginPercent: 20,
        subTenants: [],
      };
    }
    const summary = computeResellerSummary({
      subTenants: account.subTenants || [],
      seatPool: account.seatPool,
      marginPercent: account.marginPercent,
    });
    res.json({ success: true, data: { account, summary } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.upsertResellerSettings = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company context required' });
    }
    const { agencyName, brandColor = '#4f46e5', customDomain = '', seatPool = 50, marginPercent = 20 } = req.body || {};
    if (!agencyName) {
      return res.status(400).json({ success: false, message: 'Agency name is required' });
    }
    const account = await ResellerAccount.findOneAndUpdate(
      { company: companyId },
      {
        $set: {
          agencyName: String(agencyName).trim(),
          brandColor: String(brandColor || '#4f46e5').trim(),
          customDomain: String(customDomain || '').trim().toLowerCase(),
          seatPool: Math.max(5, Number(seatPool) || 50),
          marginPercent: Math.min(80, Math.max(0, Number(marginPercent) || 20)),
          updatedBy: req.user._id,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    const summary = computeResellerSummary({
      subTenants: account.subTenants,
      seatPool: account.seatPool,
      marginPercent: account.marginPercent,
    });
    res.json({ success: true, data: { account, summary }, message: 'Agency reseller settings saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.addSubTenant = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company context required' });
    }
    const { companyName, contactEmail = '', planLabel = 'Starter', seatsAllocated = 5, monthlyBilling = 0, status = 'trial', notes = '' } = req.body || {};
    if (!companyName) {
      return res.status(400).json({ success: false, message: 'Client workspace name is required' });
    }
    let account = await ResellerAccount.findOne({ company: companyId });
    if (!account) {
      account = new ResellerAccount({
        company: companyId,
        agencyName: 'Agency Workspace',
        seatPool: 50,
        marginPercent: 20,
        subTenants: [],
      });
    }
    const requestedSeats = Math.max(1, Number(seatsAllocated) || 5);
    const usedSeats = account.subTenants.reduce((sum, t) => sum + (t.seatsAllocated || 0), 0);
    if (usedSeats + requestedSeats > account.seatPool) {
      return res.status(400).json({
        success: false,
        message: `Seat pool exceeded (${usedSeats + requestedSeats}/${account.seatPool}). Increase your seat pool first.`,
      });
    }
    account.subTenants.push({
      companyName: String(companyName).trim(),
      contactEmail: String(contactEmail || '').trim().toLowerCase(),
      planLabel: String(planLabel || 'Starter').trim(),
      seatsAllocated: requestedSeats,
      monthlyBilling: Math.max(0, Number(monthlyBilling) || 0),
      status,
      notes: String(notes || '').trim(),
    });
    account.updatedBy = req.user._id;
    await account.save();
    const summary = computeResellerSummary({
      subTenants: account.subTenants,
      seatPool: account.seatPool,
      marginPercent: account.marginPercent,
    });
    res.status(201).json({ success: true, data: { account, summary }, message: 'Sub-account added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateSubTenantStatus = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company context required' });
    }
    const { status } = req.body || {};
    if (!['active', 'trial', 'suspended'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value' });
    }
    const account = await ResellerAccount.findOne({ company: companyId });
    if (!account) return res.status(404).json({ success: false, message: 'Reseller account not found' });
    const sub = account.subTenants.id(req.params.subId);
    if (!sub) return res.status(404).json({ success: false, message: 'Sub-account not found' });
    sub.status = status;
    await account.save();
    const summary = computeResellerSummary({
      subTenants: account.subTenants,
      seatPool: account.seatPool,
      marginPercent: account.marginPercent,
    });
    res.json({ success: true, data: { account, summary }, message: `Sub-account marked ${status}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteSubTenant = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company context required' });
    }
    const account = await ResellerAccount.findOne({ company: companyId });
    if (!account) return res.status(404).json({ success: false, message: 'Reseller account not found' });
    account.subTenants = account.subTenants.filter((t) => String(t._id) !== String(req.params.subId));
    await account.save();
    const summary = computeResellerSummary({
      subTenants: account.subTenants,
      seatPool: account.seatPool,
      marginPercent: account.marginPercent,
    });
    res.json({ success: true, data: { account, summary }, message: 'Sub-account removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------- AI DEAL RISK & CHURN ALERTS ----------------
exports.getDealRiskAlerts = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (companyId === null && !isSuperAdminUser(req.user)) return;
    const stuckDays = Math.max(1, Number(req.query.stuckDays) || 14);

    const dealFilter = companyId ? { tenantCompany: companyId, status: 'open' } : { status: 'open' };
    const invFilter = companyId ? { company: companyId, status: { $nin: ['paid', 'cancelled'] } } : { status: { $nin: ['paid', 'cancelled'] } };
    const ticketFilter = companyId ? { company: companyId, status: { $nin: ['resolved', 'closed'] } } : { status: { $nin: ['resolved', 'closed'] } };

    const [deals, invoices, tickets] = await Promise.all([
      Deal.find(dealFilter).select('title stage status value updatedAt createdAt').limit(300).lean(),
      Invoice.find(invFilter).select('client status balanceDue total dueDate').populate('client', 'name company').limit(300).lean(),
      Ticket.find(ticketFilter).select('client status').limit(300).lean(),
    ]);

    const report = detectDealRisks({ deals, invoices, tickets, stuckDays });
    res.json({ success: true, data: report });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------- DISCOUNT APPROVAL GUARD ----------------
exports.checkQuoteDiscount = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (companyId === null && !isSuperAdminUser(req.user)) return;
    const { items = [], quoteRef = '', notifyApprovers = false } = req.body || {};
    const pbFilter = companyId ? { company: companyId } : {};
    const priceBookItems = await PriceBookItem.find(pbFilter).select('name sku maxDiscountPercent').lean();
    const result = evaluateQuoteDiscountGuard({ items, priceBookItems });

    if (result.requiresApproval && notifyApprovers && companyId) {
      const admins = await User.find({
        company: companyId,
        isActive: true,
        role: { $in: ['admin', 'sales_manager', 'super_admin'] },
      }).select('_id').limit(5).lean();
      for (const adm of admins) {
        Notification.create({
          user: adm._id,
          title: `Discount Approval Needed${quoteRef ? ` (${quoteRef})` : ''}`,
          message: result.violations.map((v) => `${v.itemName}: ${v.appliedPercent}% (max ${v.maxAllowedPercent}%)`).join(', ').slice(0, 220),
          type: 'warning',
          actionUrl: '/approvals',
        }).catch(() => {});
      }
    }

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------- KB BOT TEST & CAPI PREVIEW ----------------
exports.testKbBot = async (req, res) => {
  try {
    const companyId = await requireTenant(req, res);
    if (companyId === null && !isSuperAdminUser(req.user)) return;
    const { message = '' } = req.body || {};
    if (!message) return res.status(400).json({ success: false, message: 'Message text is required' });
    const filter = { isPublished: true, ...(companyId ? { company: companyId } : {}) };
    const articles = await KbArticle.find(filter).select('title summary content category tags isPublished').limit(100).lean();
    const match = matchKbArticle(message, articles);
    if (!match) {
      return res.json({ success: true, data: { matched: false, reply: 'No KB match found — would route to live agent inbox.' } });
    }
    res.json({
      success: true,
      data: {
        matched: true,
        articleTitle: match.article.title,
        score: match.score,
        matchedKeywords: match.matchedKeywords,
        reply: formatKbReply(match.article),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.previewConversionPayload = async (req, res) => {
  try {
    const { eventName = 'Purchase', email = '', phone = '', value = 0, gclid = '' } = req.body || {};
    res.json({
      success: true,
      data: {
        metaConfigured: Boolean(process.env.META_PIXEL_ID && process.env.META_CAPI_ACCESS_TOKEN),
        googleConfigured: Boolean(process.env.GOOGLE_ADS_CONVERSION_WEBHOOK),
        metaPayload: buildMetaCapiPayload({ eventName, email, phone, value }),
        googlePayload: buildGoogleAdsPayload({ conversionAction: eventName, email, phone, gclid, value }),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
