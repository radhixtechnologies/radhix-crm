const mongoose = require('mongoose');
const Quotation = require('../../models/Quotation');
const Company = require('../../models/Company');
const Deal = require('../../models/Deal');
const Notification = require('../../models/Notification');
const {
  applyTenantScope,
  getTenantCompanyId,
  isSuperAdminUser,
  intersectQuery,
  resolveOwnAssigneeIds,
} = require('../../utils/tenantHelper');

const buildQuotationAccessQuery = async (baseQuery, user) => {
  let query = { ...(baseQuery || {}) };
  if (!isSuperAdminUser(user)) {
    const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
    const dealOwnerCond = ownUserId
      ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
      : { assignedTo: { $in: assigneeIds } };
    const ownDealIds = await Deal.find(await applyTenantScope({ isDeleted: { $ne: true }, ...dealOwnerCond }, user, 'deal')).distinct('_id');
    const conds = [
      ...(ownUserId ? [{ createdBy: ownUserId }] : []),
      ...(ownDealIds.length > 0 ? [{ deal: { $in: ownDealIds } }] : []),
    ];
    query = intersectQuery(query, conds.length > 0 ? { $or: conds } : { _id: null });
  }
  return applyTenantScope(query, user, 'quotation');
};
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const {
  validateQuotationPayload,
  nextAtomicPrefixedNumber,
  friendlyDbError,
} = require('../../utils/validators');

const sendError = (res, error) => {
  const friendly = friendlyDbError(error, 'Failed to process quotation request. Please try again.');
  return res.status(friendly.statusCode).json({ success: false, message: friendly.message });
};
const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeOptionalReferences = (body = {}) => {
  const normalized = { ...body };
  ['client', 'contact', 'deal'].forEach((field) => {
    if (normalized[field] === '') normalized[field] = null;
  });
  return normalized;
};
const calculate = (body = {}) => {
  const items = Array.isArray(body.items) ? body.items : [];
  const subtotal = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);
  const lineDiscount = items.reduce((sum, item) => { const amount = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0); return sum + amount * (Number(item.discount) || 0) / 100; }, 0);
  let totalDiscount = lineDiscount;
  if (body.discountType === 'percentage') totalDiscount += Math.max(0, subtotal - lineDiscount) * (Number(body.discountValue) || 0) / 100;
  if (body.discountType === 'fixed') totalDiscount += Number(body.discountValue) || 0;
  const taxable = Math.max(0, subtotal - totalDiscount);
  const taxRate = Number(body.taxRate) || 0;
  const taxAmount = body.taxInclusive ? taxable - taxable / (1 + taxRate / 100) : taxable * taxRate / 100;
  const total = body.taxInclusive ? taxable : taxable + taxAmount;
  return { subtotal, totalDiscount, taxAmount, grandTotal: total, total };
};
const nextPrefixedNumber = async (Model, field, prefix, scopeFilter, scopeKey) =>
  nextAtomicPrefixedNumber(Model, field, prefix, scopeFilter, scopeKey);
const queryOptions = async (req) => {
  const { page = 1, limit = 10, status, search } = req.query;
  const query = { isDeleted: { $ne: true } };
  if (status) query.status = status;
  if (search) {
    const rx = { $regex: escapeRegex(String(search).trim()), $options: 'i' };
    query.$or = [{ quotationName: rx }, { quotationNumber: rx }, { 'customClientDetails.name': rx }, { 'customClientDetails.company': rx }];
  }
  const scopedQuery = await buildQuotationAccessQuery(query, req.user);
  return { query: scopedQuery, page: Math.max(1, Number(page) || 1), limit: Math.min(100, Math.max(1, Number(limit) || 10)) };
};
exports.getQuotations = async (req, res) => {
  try {
    const { query, page, limit } = await queryOptions(req);
    const [data, total, summaryAgg] = await Promise.all([
      Quotation.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .populate('client', 'name company email').populate('deal', 'title name value').lean(),
      Quotation.countDocuments(query),
      Quotation.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
            sent: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
            accepted: { $sum: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } },
            rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
            totalValue: { $sum: { $ifNull: ['$grandTotal', { $ifNull: ['$total', 0] }] } },
          },
        },
      ]),
    ]);
    const summary = summaryAgg[0] || { total: 0, draft: 0, sent: 0, accepted: 0, rejected: 0, totalValue: 0 };
    res.json({ success: true, data, total, page, pages: Math.ceil(total / limit), summary });
  } catch (e) { sendError(res, e); }
};
exports.getQuotation = async (req, res) => { try { if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quotation id' }); const data = await Quotation.findOne(await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)).populate('client').populate('contact').populate('deal'); if (!data) return res.status(404).json({ success: false, message: 'Quotation not found' }); res.json({ success: true, data }); } catch (e) { sendError(res, e); } };
exports.createQuotation = async (req, res) => {
  try {
    const body = normalizeOptionalReferences(req.body);
    delete body._id;
    delete body.tenantCompany;
    delete body.createdBy;
    delete body.quotationNumber;

    const validationError = validateQuotationPayload(body);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const companyId = await getTenantCompanyId(req.user);
    const scopeFilter = companyId ? { tenantCompany: companyId } : { tenantCompany: null };
    const scopeKey = companyId ? String(companyId) : 'global';
    const totals = calculate(body);

    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const quotationNumber = await nextPrefixedNumber(Quotation, 'quotationNumber', 'QUO', scopeFilter, scopeKey);
        const data = await Quotation.create({
          ...body,
          quotationNumber,
          tenantCompany: companyId || null,
          createdBy: req.user._id,
          ...totals,
        });
        return res.status(201).json({ success: true, data });
      } catch (err) {
        if (err?.code === 11000 && attempt < 3) {
          lastErr = err;
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } catch (e) {
    return sendError(res, e);
  }
};
exports.updateQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quotation id' });
    const accessQuery = await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user);
    const existing = await Quotation.findOne(accessQuery).lean();
    if (!existing) return res.status(404).json({ success: false, message: 'Quotation not found' });
    const body = normalizeOptionalReferences(req.body);
    delete body._id; delete body.tenantCompany; delete body.createdBy; delete body.quotationNumber;
    const mergedForCalc = {
      items: body.items !== undefined ? body.items : existing.items,
      discountType: body.discountType !== undefined ? body.discountType : existing.discountType,
      discountValue: body.discountValue !== undefined ? body.discountValue : existing.discountValue,
      taxRate: body.taxRate !== undefined ? body.taxRate : existing.taxRate,
      taxInclusive: body.taxInclusive !== undefined ? body.taxInclusive : existing.taxInclusive,
      customClientDetails: body.customClientDetails !== undefined ? body.customClientDetails : existing.customClientDetails,
    };
    const validationError = validateQuotationPayload(mergedForCalc);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }
    const data = await Quotation.findOneAndUpdate(accessQuery, { ...body, ...calculate(mergedForCalc) }, { new: true, runValidators: true });
    res.json({ success: true, data });
  } catch (e) { sendError(res, e); }
};
exports.deleteQuotation = async (req, res) => { try { if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quotation id' }); const data = await Quotation.findOneAndUpdate(await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user), { isDeleted: true }, { new: true }); if (!data) return res.status(404).json({ success: false, message: 'Quotation not found' }); res.json({ success: true, message: 'Quotation deleted' }); } catch (e) { sendError(res, e); } };
exports.sendQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quotation id' });
    const quotation = await Quotation.findOne(
      await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    ).populate('client', 'name email company').populate('contact', 'email firstName lastName');
    if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

    const recipient = quotation.contact?.email || quotation.client?.email || quotation.customClientDetails?.email || '';
    let emailDelivered = false;
    if (recipient) {
      try {
        const { sendEmail } = require('../../utils/emailService');
        const publicBase = String(process.env.FRONTEND_URL || 'https://crm.radhix.com').split(',')[0].trim().replace(/\/$/, '');
        const quoteLink = quotation.publicToken ? `${publicBase}/quote/${quotation.publicToken}` : '';
        await sendEmail({
          to: recipient,
          subject: `Quotation ${quotation.quotationNumber}: ${quotation.quotationName}`,
          html: `<p>Hi ${quotation.client?.name || quotation.customClientDetails?.name || 'there'},</p>
            <p>Please review your quotation <strong>${quotation.quotationNumber}</strong> (${quotation.quotationName}) for <strong>${quotation.currency || 'INR'} ${(Number(quotation.grandTotal || quotation.total) || 0).toLocaleString('en-IN')}</strong>.</p>
            ${quoteLink ? `<p><a href="${quoteLink}">View & Approve Quotation Online</a></p>` : ''}
            <p>Thank you!</p>`,
        });
        emailDelivered = true;
      } catch (mailErr) {
        console.warn('[Quotation Email] Could not send email:', mailErr.message);
      }
    }

    quotation.status = 'sent';
    quotation.emailSent = emailDelivered;
    quotation.emailSentAt = new Date();
    await quotation.save();
    res.json({
      success: true,
      data: quotation,
      emailSent: emailDelivered,
      message: emailDelivered
        ? `Quotation emailed to ${recipient} and marked as Sent.`
        : recipient
          ? 'Quotation marked as Sent (SMTP email not configured — share the public link directly).'
          : 'Quotation marked as Sent (no recipient email found).',
    });
  } catch (e) { sendError(res, e); }
};
exports.generatePDF = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quotation id' });
    const quotation = await Quotation.findOne(await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user))
      .populate('client')
      .populate('contact');
    if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

    const tenantKey = quotation.tenantCompany ? String(quotation.tenantCompany) : 'default';
    const relativeDir = quotation.tenantCompany
      ? `tenants/${tenantKey}/quotations`
      : 'quotations';
    const dir = path.join(__dirname, '../../../uploads', relativeDir);
    fs.mkdirSync(dir, { recursive: true });
    const safeNumber = String(quotation.quotationNumber || quotation._id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `quotation_${safeNumber}.pdf`;
    const filePath = path.join(dir, fileName);
    const company = quotation.tenantCompany
      ? await Company.findById(quotation.tenantCompany).select('name address gstin email phone').lean()
      : null;
    const { generateRadhixQuotationPDF } = require('../../utils/radhixQuotationPdf');
    await generateRadhixQuotationPDF(quotation, filePath, { company });
    quotation.pdfUrl = `/uploads/${relativeDir}/${fileName}?v=${Date.now()}`;
    await quotation.save();
    res.json({ success: true, data: quotation });
  } catch (e) {
    sendError(res, e);
  }
};

exports.shareQuotationLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid quotation id' });
    const quotation = await Quotation.findOne(await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user));
    if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

    if (!quotation.publicToken) {
      quotation.publicToken = crypto.randomBytes(12).toString('hex');
    }
    if (quotation.status === 'draft') {
      quotation.status = 'sent';
    }
    quotation.sharedAt = new Date();
    await quotation.save();

    res.json({
      success: true,
      data: quotation,
      publicToken: quotation.publicToken,
      sharePath: `/quote/${quotation.publicToken}`,
      message: 'Public client approval & payment link generated!',
    });
  } catch (e) {
    sendError(res, e);
  }
};

exports.getPublicQuotation = async (req, res) => {
  try {
    const quotation = await Quotation.findOne({
      publicToken: req.params.token,
      isDeleted: { $ne: true },
    })
      .populate('client', 'name company email phone address')
      .populate('deal', 'title stage value')
      .lean();

    if (!quotation) {
      return res.status(404).json({ success: false, message: 'Quotation link is invalid or expired' });
    }

    Quotation.updateOne(
      { _id: quotation._id },
      { $inc: { viewCount: 1 }, $set: { lastViewedAt: new Date() } }
    ).catch(() => {});

    const company = quotation.tenantCompany
      ? await Company.findById(quotation.tenantCompany)
          .select('name logo upiId upiName address gstin bankDetails branding')
          .lean()
      : null;

    res.json({
      success: true,
      data: { quotation, company },
    });
  } catch (e) {
    sendError(res, e);
  }
};

exports.createQuotationRevision = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid quotation id' });
    }
    const quotation = await Quotation.findOne(
      await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    );
    if (!quotation) {
      return res.status(404).json({ success: false, message: 'Quotation not found' });
    }

    const currentVersion = Number(quotation.version || 1);
    const snapshot = {
      quotationName: quotation.quotationName,
      items: quotation.items || [],
      discountType: quotation.discountType,
      discountValue: quotation.discountValue,
      taxRate: quotation.taxRate,
      taxInclusive: quotation.taxInclusive,
      subtotal: quotation.subtotal,
      totalDiscount: quotation.totalDiscount,
      taxAmount: quotation.taxAmount,
      grandTotal: quotation.grandTotal || quotation.total || 0,
      paymentTerms: quotation.paymentTerms,
      deliveryTimeline: quotation.deliveryTimeline,
      notes: quotation.notes,
    };

    if (!Array.isArray(quotation.revisions)) quotation.revisions = [];
    quotation.revisions.push({
      version: currentVersion,
      savedAt: new Date(),
      savedByName: req.user?.name || req.user?.email || 'Team',
      note: String(req.body?.note || `Snapshot of v${currentVersion}`).trim().slice(0, 240),
      grandTotal: snapshot.grandTotal,
      itemsCount: snapshot.items.length,
      snapshot,
    });
    quotation.version = currentVersion + 1;
    await quotation.save();

    res.json({
      success: true,
      data: quotation,
      message: `Saved revision v${currentVersion} and bumped quote to v${quotation.version}.`,
    });
  } catch (e) {
    sendError(res, e);
  }
};

exports.trackPublicQuotationEngagement = async (req, res) => {
  try {
    const rawSec = Number(req.body?.seconds || 0);
    const safeSec = Math.min(300, Math.max(1, Math.round(rawSec)));
    const result = await Quotation.updateOne(
      { publicToken: req.params.token, isDeleted: { $ne: true } },
      { $inc: { totalViewSeconds: safeSec }, $set: { lastViewedAt: new Date() } }
    );
    if (!result.matchedCount) {
      return res.status(404).json({ success: false, message: 'Quotation link not found' });
    }
    res.json({ success: true });
  } catch (e) {
    sendError(res, e);
  }
};

exports.respondPublicQuotation = async (req, res) => {
  try {
    const { action, signedByName = '', signatureDataUrl = '', feedback = '' } = req.body;
    if (!['accepted', 'rejected'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be accepted or rejected' });
    }

    const quotation = await Quotation.findOne({
      publicToken: req.params.token,
      isDeleted: { $ne: true },
    });
    if (!quotation) {
      return res.status(404).json({ success: false, message: 'Quotation link is invalid or expired' });
    }

    if (quotation.status === 'accepted' && action === 'accepted') {
      return res.json({ success: true, data: quotation, message: 'Quotation already accepted' });
    }

    quotation.status = action;
    quotation.clientFeedback = String(feedback || '').trim();
    if (action === 'accepted') {
      quotation.acceptedAt = new Date();
      quotation.clientSignature = {
        signedByName: String(signedByName || '').trim() || 'Authorized Signatory',
        signatureDataUrl: String(signatureDataUrl || ''),
        signedAt: new Date(),
        ipAddress: req.ip || req.headers['x-forwarded-for'] || '',
      };
    } else {
      quotation.rejectedAt = new Date();
    }
    await quotation.save();

    if (quotation.deal) {
      try {
        const deal = await Deal.findById(quotation.deal);
        if (deal) {
          if (action === 'accepted' && ['new-deal', 'proposal', 'quotation'].includes(deal.stage)) {
            deal.stage = 'negotiation';
          }
          await deal.save();
          if (deal.assignedTo) {
            await Notification.create({
              user: deal.assignedTo,
              title: action === 'accepted' ? '🎉 Client Accepted Quotation!' : '📝 Client Requested Quotation Changes',
              message: `${quotation.quotationName} (${quotation.quotationNumber}) — ${action === 'accepted' ? `Signed by ${quotation.clientSignature.signedByName}` : quotation.clientFeedback || 'Revision requested'}`,
              type: action === 'accepted' ? 'success' : 'warning',
              actionUrl: `/sales/quotations/${quotation._id}`,
            }).catch(() => {});
          }
        }
      } catch (dealErr) {
        console.warn('Deal sync after quotation response warning:', dealErr.message);
      }
    }

    res.json({
      success: true,
      data: quotation,
      message:
        action === 'accepted'
          ? 'Quotation approved and digitally signed! Thank you.'
          : 'Your feedback has been shared with our sales team.',
    });
  } catch (e) {
    sendError(res, e);
  }
};

exports.convertQuotationToInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid quotation id' });
    }
    const Invoice = require('../../models/Invoice');
    const Client = require('../../models/Client');
    const logActivity = require('../../utils/activityLogger');

    const quotation = await Quotation.findOne(
      await buildQuotationAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    )
      .populate('client')
      .populate('deal');
    if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

    const tenantCompanyId = quotation.tenantCompany || (await getTenantCompanyId(req.user)) || null;

    if (quotation.convertedToInvoice) {
      const existing = await Invoice.findOne(
        await applyTenantScope({ _id: quotation.convertedToInvoice }, req.user, 'default')
      );
      if (existing) {
        return res.json({
          success: true,
          alreadyConverted: true,
          data: existing,
          message: 'Invoice already created from this quotation',
        });
      }
    }

    let clientId = quotation.client?._id || quotation.client || null;
    const clientName = quotation.client?.name || quotation.customClientDetails?.name || 'Client';
    const clientEmail = quotation.client?.email || quotation.customClientDetails?.email || '';
    const clientPhone = quotation.client?.phone || quotation.customClientDetails?.phone || '';
    const clientAddress = quotation.customClientDetails?.address || '';

    if (!clientId) {
      const { ownEmpId } = await resolveOwnAssigneeIds(req.user);
      const createdClient = await Client.create({
        tenantCompany: tenantCompanyId || null,
        company: quotation.customClientDetails?.company || '',
        name: clientName,
        email: clientEmail,
        phone: clientPhone,
        status: 'active',
        ...(ownEmpId ? { assignedTo: ownEmpId } : {}),
        createdBy: req.user._id,
      });
      clientId = createdClient._id;
      quotation.client = clientId;
    }

    const invoiceNumber = await nextPrefixedNumber(
      Invoice,
      'invoiceNumber',
      'INV',
      tenantCompanyId ? { company: tenantCompanyId } : { company: null }
    );

    const mappedItems = (Array.isArray(quotation.items) ? quotation.items : []).map((item) => {
      const qty = Number(item.quantity) || 1;
      const rate = Number(item.unitPrice ?? item.rate) || 0;
      const disc = Number(item.discount) || 0;
      const net = qty * rate * (1 - disc / 100);
      return {
        name: item.itemName || item.name || item.description || 'Service Item',
        description: item.description || item.itemName || item.name || '',
        quantity: qty,
        unit: item.unit || 'NOS',
        rate,
        taxRate: Number(quotation.taxRate) || 0,
        amount: Math.round(net * 100) / 100,
      };
    });

    const totalAmount = Number(quotation.grandTotal ?? quotation.total ?? 0);
    const invoice = await Invoice.create({
      company: tenantCompanyId,
      invoiceNumber,
      client: clientId,
      relatedDeal: quotation.deal?._id || quotation.deal || null,
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
      items: mappedItems,
      billedTo: {
        name: clientName,
        address: clientAddress,
      },
      subtotal: Number(quotation.subtotal) || totalAmount,
      tax: Number(quotation.taxAmount) || 0,
      taxRate: Number(quotation.taxRate) || 0,
      discount: Number(quotation.totalDiscount) || 0,
      total: totalAmount,
      balanceDue: totalAmount,
      status: 'sent',
      customerNotes: quotation.notes || '',
      terms: quotation.paymentTerms || '',
      notes: `Converted from Quotation ${quotation.quotationNumber}`,
      createdBy: req.user._id,
    });

    quotation.convertedToInvoice = invoice._id;
    quotation.convertedAt = new Date();
    if (['draft', 'sent'].includes(quotation.status)) {
      quotation.status = 'accepted';
      quotation.acceptedAt = quotation.acceptedAt || new Date();
    }
    await quotation.save();

    await logActivity(
      req.user._id,
      'convert',
      'sales',
      'Quotation',
      quotation._id,
      { quotationNumber: quotation.quotationNumber, invoiceId: invoice._id, invoiceNumber },
      req.ip
    );

    res.status(201).json({
      success: true,
      data: invoice,
      message: `Converted to GST Invoice #${invoiceNumber}!`,
    });
  } catch (e) {
    sendError(res, e);
  }
};
