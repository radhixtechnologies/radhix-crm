const crypto = require('crypto');
const mongoose = require('mongoose');
const Contract = require('../../models/Contract');
const Company = require('../../models/Company');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');
const { sendEmail } = require('../../utils/emailService');

const TEMPLATES = {
  service_agreement: `SERVICE AGREEMENT\n\nThis Agreement is entered into on {date} between {companyName} ("Service Provider") and {clientName} ("Client").\n\n1. Scope of Services\nService Provider agrees to deliver the project/services agreed in writing between both parties.\n\n2. Commercials & Payment Terms\nTotal Contract Value: {value}. Payment shall be released as per agreed milestones within 7 days of invoice.\n\n3. Confidentiality & IP Ownership\nUpon full payment, final approved deliverables transfer to Client. Both parties agree to keep confidential data secure.\n\n4. Termination\nEither party may terminate with 15 days written notice. Completed work remains payable.`,
  nda: `NON-DISCLOSURE AGREEMENT (NDA)\n\nEffective Date: {date}\nParties: {companyName} and {clientName}\n\n1. Confidential Information\nBoth parties agree to protect all business, technical, financial, and customer data disclosed during collaboration.\n\n2. Non-Use & Protection\nConfidential information shall be used solely for evaluating and executing the business relationship and not shared with unauthorized third parties.\n\n3. Term\nThis NDA remains in effect for 2 years from the effective date.`,
  amc: `ANNUAL MAINTENANCE CONTRACT (AMC)\n\nEffective Date: {date}\nProvider: {companyName} | Client: {clientName}\nAnnual AMC Value: {value}\n\n1. Coverage\nSecurity updates, uptime monitoring, bug fixes, and priority email/WhatsApp support during business hours.\n\n2. Exclusions\nMajor new feature development or third-party server/API charges are billed separately.\n\n3. Renewal\nContract renews annually upon mutual confirmation.`,
  retainer: `MONTHLY RETAINER AGREEMENT\n\nStart Date: {date}\nProvider: {companyName} | Client: {clientName}\nRetainer Fee: {value}\n\n1. Dedicated Support & Deliverables\nProvider commits monthly hours/deliverables agreed in the kickoff scope.\n\n2. Billing\nInvoices are raised on the 1st of each billing cycle and due within 7 days.\n\n3. Notice Period\n30 days written notice is required for pause or cancellation.`,
};

exports.getTemplates = (req, res) => {
  res.json({ success: true, data: TEMPLATES });
};

exports.getContracts = async (req, res) => {
  try {
    const { search = '', status = '', type = '' } = req.query;
    let query = await applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'contract');
    if (status) query.status = status;
    if (type) query.type = type;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [
        { title: rx },
        { contractNumber: rx },
        { customClientName: rx },
        { customClientEmail: rx },
      ];
    }

    const [items, summaryAgg] = await Promise.all([
      Contract.find(query)
        .populate('client', 'name company email phone')
        .populate('deal', 'title name value')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      Contract.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
            sent: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
            signed: { $sum: { $cond: [{ $eq: ['$status', 'signed'] }, 1, 0] } },
            totalValue: { $sum: { $ifNull: ['$value', 0] } },
          },
        },
      ]),
    ]);

    const summary = summaryAgg[0] || { total: 0, draft: 0, sent: 0, signed: 0, totalValue: 0 };
    res.json({ success: true, data: items, total: items.length, summary });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.createContract = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const count = await Contract.countDocuments(companyId ? { tenantCompany: companyId } : {});
    const contractNumber = `CTR-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const body = { ...req.body };
    if (!body.client) body.client = null;
    if (!body.deal) body.deal = null;
    delete body._id;
    delete body.tenantCompany;
    delete body.createdBy;
    delete body.publicToken;

    const contract = await Contract.create({
      ...body,
      contractNumber,
      tenantCompany: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: contract });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.updateContract = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid contract ID' });
    }
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'contract');
    const allowed = ['title', 'type', 'client', 'deal', 'status', 'value', 'currency', 'billingCycle', 'autoRenew', 'startDate', 'endDate', 'content', 'customClientName', 'customClientEmail'];
    const update = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) update[key] = req.body[key] === '' && (key === 'client' || key === 'deal') ? null : req.body[key];
    }
    const contract = await Contract.findOneAndUpdate(query, { $set: update }, { new: true });
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });
    res.json({ success: true, data: contract });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.deleteContract = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid contract ID' });
    }
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'contract');
    const contract = await Contract.findOneAndUpdate(query, { isDeleted: true }, { new: true });
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });
    res.json({ success: true, message: 'Contract deleted' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.shareContract = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid contract ID' });
    }
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'contract');
    const contract = await Contract.findOne(query).populate('client', 'name email company');
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found' });

    if (!contract.publicToken) contract.publicToken = crypto.randomBytes(20).toString('hex');
    if (contract.status === 'draft') contract.status = 'sent';
    await contract.save();

    const sharePath = `/contract/${contract.publicToken}`;
    const frontendBase = String(process.env.FRONTEND_URL || '').replace(/\/$/, '');
    const fullUrl = frontendBase ? `${frontendBase}${sharePath}` : sharePath;
    const recipient = contract.client?.email || contract.customClientEmail || '';
    let emailSent = false;

    if (req.body?.sendEmail && recipient) {
      try {
        await sendEmail({
          to: recipient,
          subject: `Agreement Ready for Signature: ${contract.title} (#${contract.contractNumber})`,
          text: `Please review and digitally sign the agreement "${contract.title}" here: ${fullUrl}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px;border:1px solid #e2e8f0;border-radius:10px;">
            <h2 style="margin-top:0;color:#1e3a8a;">Agreement Ready for e-Signature</h2>
            <p>Please review and sign <strong>${contract.title}</strong> (#${contract.contractNumber}):</p>
            <p><a href="${fullUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;">Review & Sign Agreement</a></p>
          </div>`,
        });
        emailSent = true;
      } catch (err) {
        console.warn('[Contract Share] Email send failed:', err.message);
      }
    }

    res.json({
      success: true,
      data: contract,
      sharePath,
      emailSent,
      message: req.body?.sendEmail
        ? (emailSent ? `Link sent to ${recipient}` : 'Share link generated (email could not be sent — copy link manually).')
        : 'e-Sign link ready!',
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.getPublicContract = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const contract = await Contract.findOne({ publicToken: token, isDeleted: { $ne: true } })
      .populate('client', 'name company email phone')
      .lean();
    if (!contract) return res.status(404).json({ success: false, message: 'Contract link invalid or expired.' });

    const company = contract.tenantCompany
      ? await Company.findById(contract.tenantCompany).select('name email phone website gstin branding address').lean()
      : null;

    res.json({ success: true, data: { contract, company } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.signPublicContract = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const contract = await Contract.findOne({ publicToken: token, isDeleted: { $ne: true } });
    if (!contract) return res.status(404).json({ success: false, message: 'Contract not found.' });

    const action = req.body?.action === 'declined' ? 'declined' : 'signed';
    const signedByName = String(req.body?.signedByName || '').trim();
    if (action === 'signed' && !signedByName) {
      return res.status(400).json({ success: false, message: 'Full name is required to sign.' });
    }

    contract.status = action;
    contract.clientSignature = {
      signedByName,
      signedAt: new Date(),
      signatureDataUrl: action === 'signed' ? String(req.body?.signatureDataUrl || '') : '',
      ipAddress: req.ip || '',
      feedback: String(req.body?.feedback || '').trim().slice(0, 500),
    };
    await contract.save();

    res.json({
      success: true,
      data: contract,
      message: action === 'signed' ? 'Agreement digitally signed & accepted!' : 'Revision request submitted.',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
