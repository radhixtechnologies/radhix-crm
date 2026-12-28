const crypto = require('crypto');
const mongoose = require('mongoose');
const Freelancer = require('../../models/Freelancer');
const Lead = require('../../models/Lead');
const User = require('../../models/User');
const Contract = require('../../models/Contract');
const Company = require('../../models/Company');
const Notification = require('../../models/Notification');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');
const { findExistingDuplicateLead } = require('../../utils/leadIntake');
const { removeTenantUploadByUrl } = require('../../utils/tenantStorage');
const { isAdminOrManager, maskPhone, maskEmail } = require('../../utils/privacyMask');
const { recordLeadRemarkAndFollowUp } = require('../../utils/followUpSync');

const sendError = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });

const assertAdminManager = (req, res) => {
  if (!isAdminOrManager(req.user)) {
    res.status(403).json({ success: false, message: 'Only administrators or sales managers can manage freelancers.' });
    return false;
  }
  return true;
};

const generateReferralCode = (name = 'FR') => {
  const prefix = String(name || 'FR').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'FR';
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}${rand}`;
};

const generateTempPassword = () => `Fl@${crypto.randomBytes(4).toString('hex')}`;

const computeSuggestedCommission = (freelancer, leadValue = 0) => {
  if (!freelancer) return 0;
  if (freelancer.commissionModel === 'percentage') {
    return Math.round(((Number(leadValue) || 0) * (Number(freelancer.commissionRate) || 0)) / 100);
  }
  if (freelancer.commissionModel === 'per_qualified') {
    return Number(freelancer.commissionRate) || 0;
  }
  return 0;
};

const formatLeadForFreelancer = (lead, maskContacts) => {
  const obj = typeof lead.toObject === 'function' ? lead.toObject() : { ...lead };
  if (maskContacts) {
    if (obj.phone) obj.phone = maskPhone(obj.phone);
    if (obj.email) obj.email = maskEmail(obj.email);
    obj.contactMasked = true;
  }
  return obj;
};

const getOwnFreelancer = async (req) => {
  const freelancer = await Freelancer.findOne({ user: req.user._id, isDeleted: { $ne: true } })
    .populate('ndaContract', 'contractNumber title status publicToken clientSignature.signedAt clientSignature.signedByName');
  if (!freelancer) {
    const err = new Error('Freelancer profile not found for this account.');
    err.statusCode = 404;
    throw err;
  }
  return freelancer;
};

// ═══════════════════════════════════════════════════════
// ADMIN / MANAGER ENDPOINTS
// ═══════════════════════════════════════════════════════

exports.getFreelancers = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const { search = '', status = '', kycStatus = '' } = req.query;
    const baseQuery = await applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'freelancer');
    if (status) baseQuery.status = status;
    if (kycStatus) baseQuery.kycStatus = kycStatus;
    let query = baseQuery;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const searchClause = { $or: [{ name: rx }, { email: rx }, { phone: rx }, { city: rx }, { referralCode: rx }] };
      query = { $and: [baseQuery, searchClause] };
    }

    const freelancers = await Freelancer.find(query)
      .populate('ndaContract', 'contractNumber status publicToken')
      .sort({ createdAt: -1 })
      .lean();

    const ids = freelancers.map((f) => f._id);
    const leadStatsAgg = ids.length
      ? await Lead.aggregate([
        { $match: { freelancerId: { $in: ids }, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: '$freelancerId',
            totalLeads: { $sum: 1 },
            importedLeads: { $sum: { $cond: [{ $eq: ['$source', 'freelancer'] }, 1, 0] } },
            qualifiedLeads: { $sum: { $cond: [{ $eq: ['$status', 'qualified'] }, 1, 0] } },
            convertedLeads: { $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] } },
            pendingApprovals: { $sum: { $cond: [{ $eq: ['$freelancerCommissionStatus', 'pending_approval'] }, 1, 0] } },
          },
        },
      ])
      : [];

    const statsMap = new Map(leadStatsAgg.map((row) => [String(row._id), row]));
    const summary = {
      totalFreelancers: freelancers.length,
      activeCount: 0,
      pendingKycCount: 0,
      pendingApprovalsCount: 0,
      totalEarned: 0,
      totalPaid: 0,
      totalPending: 0,
    };

    const data = freelancers.map((f) => {
      const st = statsMap.get(String(f._id)) || {
        totalLeads: 0,
        importedLeads: 0,
        qualifiedLeads: 0,
        convertedLeads: 0,
        pendingApprovals: 0,
      };
      if (f.status === 'active') summary.activeCount += 1;
      if (f.kycStatus === 'pending') summary.pendingKycCount += 1;
      summary.pendingApprovalsCount += st.pendingApprovals || 0;
      summary.totalEarned += Number(f.commissionEarned) || 0;
      summary.totalPaid += Number(f.commissionPaid) || 0;
      return {
        ...f,
        stats: st,
        pendingPayout: Math.max(0, (Number(f.commissionEarned) || 0) - (Number(f.commissionPaid) || 0)),
        pendingDocsCount: (f.documents || []).filter((d) => d.status === 'pending').length,
      };
    });
    summary.totalPending = Math.max(0, summary.totalEarned - summary.totalPaid);

    res.json({ success: true, data, total: data.length, summary });
  } catch (error) {
    sendError(res, error);
  }
};

exports.createFreelancer = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const companyId = await getTenantCompanyId(req.user);
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required.' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'A user account with this email already exists.' });
    }

    const tempPassword = String(req.body?.password || '').trim() || generateTempPassword();
    if (tempPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }

    const user = await User.create({
      name,
      email,
      password: tempPassword,
      role: 'freelancer',
      department: 'Freelancer',
      company: companyId || undefined,
      isActive: true,
    });

    const skills = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s) => String(s).trim()).filter(Boolean)
      : String(req.body?.skills || '').split(',').map((s) => s.trim()).filter(Boolean);

    const referralCode = String(req.body?.referralCode || '').trim().toUpperCase() || generateReferralCode(name);

    const freelancer = await Freelancer.create({
      user: user._id,
      tenantCompany: companyId || null,
      name,
      email,
      phone: String(req.body?.phone || '').trim(),
      city: String(req.body?.city || '').trim(),
      skills,
      referralCode,
      status: req.body?.status || 'pending_kyc',
      commissionModel: req.body?.commissionModel || 'per_qualified',
      commissionRate: Math.max(0, Number(req.body?.commissionRate) || 0),
      maskContacts: req.body?.maskContacts !== undefined ? Boolean(req.body.maskContacts) : true,
      bankDetails: {
        bankName: req.body?.bankDetails?.bankName || '',
        accountHolder: req.body?.bankDetails?.accountHolder || name,
        accountNumber: req.body?.bankDetails?.accountNumber || '',
        ifscCode: req.body?.bankDetails?.ifscCode || '',
        upiId: req.body?.bankDetails?.upiId || '',
      },
      notes: req.body?.notes || '',
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      data: freelancer,
      credentials: { email, temporaryPassword: tempPassword, loginUrl: '/login', portalPath: '/freelancer' },
      message: 'Freelancer account created! Share the temporary login credentials securely.',
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getFreelancer = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid freelancer ID' });
    }
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query)
      .populate('ndaContract', 'contractNumber title status publicToken clientSignature')
      .lean();
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    const leads = await Lead.find({ freelancerId: freelancer._id, isDeleted: { $ne: true } })
      .select('name phone email company source status value followUpDate followUpTime lastRemark freelancerCommissionStatus freelancerCommissionAmount createdAt')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, data: { ...freelancer, leads } });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateFreelancer = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid freelancer ID' });
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const allowed = ['name', 'phone', 'city', 'status', 'commissionModel', 'commissionRate', 'maskContacts', 'kycStatus', 'kycRemarks', 'bankDetails', 'notes'];
    const update = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) update[k] = req.body[k];
    }
    if (req.body.skills !== undefined) {
      update.skills = Array.isArray(req.body.skills)
        ? req.body.skills.map((s) => String(s).trim()).filter(Boolean)
        : String(req.body.skills || '').split(',').map((s) => s.trim()).filter(Boolean);
    }

    const freelancer = await Freelancer.findOneAndUpdate(query, { $set: update }, { new: true });
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    if (freelancer.user && (update.status === 'blocked' || update.status === 'active')) {
      await User.findByIdAndUpdate(freelancer.user, { isActive: update.status !== 'blocked' });
    }
    res.json({ success: true, data: freelancer, message: 'Freelancer updated!' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.resetFreelancerPassword = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid freelancer ID' });
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query);
    if (!freelancer || !freelancer.user) return res.status(404).json({ success: false, message: 'Freelancer login user not found' });

    const newPassword = String(req.body?.password || '').trim() || generateTempPassword();
    if (newPassword.length < 6) return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });

    const user = await User.findById(freelancer.user).select('+password');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    user.password = newPassword;
    await user.save();

    res.json({ success: true, credentials: { email: user.email, temporaryPassword: newPassword }, message: 'Password reset successfully!' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deleteFreelancer = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid freelancer ID' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOneAndUpdate(query, { isDeleted: true, status: 'blocked' }, { new: true });
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });
    if (freelancer.user) {
      await User.findByIdAndUpdate(freelancer.user, { isActive: false });
    }
    res.json({ success: true, message: 'Freelancer removed and login deactivated.' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.assignLeadsToFreelancer = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const freelancerId = req.params.id || req.body?.freelancerId;
    const leadIds = Array.isArray(req.body?.leadIds) ? req.body.leadIds.filter((id) => mongoose.isValidObjectId(id)) : [];
    if (!mongoose.isValidObjectId(freelancerId) || leadIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Select a valid freelancer and at least one lead.' });
    }
    const fQuery = await applyTenantScope({ _id: freelancerId, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(fQuery);
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    const lQuery = await applyTenantScope({ _id: { $in: leadIds }, isDeleted: { $ne: true } }, req.user, 'lead');
    const result = await Lead.updateMany(lQuery, { $set: { freelancerId: freelancer._id, updatedAt: new Date() } });

    if (freelancer.user) {
      Notification.create({
        user: freelancer.user,
        title: `📋 ${result.modifiedCount} Lead(s) Assigned`,
        message: `${result.modifiedCount} new lead(s) assigned to your Freelancer Panel.`,
        type: 'info',
        actionUrl: '/freelancer',
      }).catch(() => {});
    }

    res.json({ success: true, modifiedCount: result.modifiedCount, message: `Assigned ${result.modifiedCount} lead(s) to ${freelancer.name}!` });
  } catch (error) {
    sendError(res, error);
  }
};

exports.uploadFreelancerDocument = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  const companyId = await getTenantCompanyId(req.user);
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      if (req.file?.publicUrl) removeTenantUploadByUrl(req.file.publicUrl, companyId);
      return res.status(400).json({ success: false, message: 'Invalid freelancer ID' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'Please attach a document file.' });

    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query);
    if (!freelancer) {
      if (req.file?.publicUrl) removeTenantUploadByUrl(req.file.publicUrl, companyId);
      return res.status(404).json({ success: false, message: 'Freelancer not found' });
    }

    freelancer.documents.push({
      name: String(req.body?.name || req.file.originalname || 'Document').trim(),
      url: req.file.publicUrl || `/uploads/documents/${req.file.filename}`,
      category: req.body?.category || 'other',
      status: req.body?.status === 'verified' ? 'verified' : 'pending',
      remarks: String(req.body?.remarks || '').trim(),
      size: req.file.size || 0,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
    });
    await freelancer.save();
    res.status(201).json({ success: true, data: freelancer.documents, message: 'Document uploaded!' });
  } catch (error) {
    if (req.file?.publicUrl) removeTenantUploadByUrl(req.file.publicUrl, companyId);
    sendError(res, error);
  }
};

exports.verifyFreelancerDocument = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query);
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    const doc = freelancer.documents.id(req.params.docId);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    const status = ['verified', 'rejected', 'pending'].includes(req.body?.status) ? req.body.status : 'verified';
    doc.status = status;
    if (req.body?.remarks !== undefined) doc.remarks = String(req.body.remarks).trim();

    const kycDocs = freelancer.documents.filter((d) => ['aadhaar', 'pan', 'bank_proof'].includes(d.category));
    if (kycDocs.length > 0 && kycDocs.every((d) => d.status === 'verified')) {
      freelancer.kycStatus = 'verified';
      if (freelancer.status === 'pending_kyc') freelancer.status = 'active';
    } else if (status === 'rejected' && ['aadhaar', 'pan', 'bank_proof'].includes(doc.category)) {
      freelancer.kycStatus = 'rejected';
    }

    await freelancer.save();
    res.json({ success: true, data: freelancer, message: `Document marked ${status}!` });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deleteFreelancerDocument = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query);
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    const doc = freelancer.documents.id(req.params.docId);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    const url = doc.url;
    doc.deleteOne();
    await freelancer.save();
    if (url) removeTenantUploadByUrl(url, freelancer.tenantCompany);
    res.json({ success: true, data: freelancer.documents, message: 'Document deleted.' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.createFreelancerNda = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query);
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    const company = freelancer.tenantCompany
      ? await Company.findById(freelancer.tenantCompany).select('name').lean()
      : null;
    const companyName = company?.name || 'Our Company';
    const count = await Contract.countDocuments(freelancer.tenantCompany ? { tenantCompany: freelancer.tenantCompany } : {});
    const contractNumber = `FR-NDA-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const publicToken = crypto.randomBytes(20).toString('hex');

    const content = `FREELANCER NDA & COMMISSION AGREEMENT\n\nDate: ${new Date().toLocaleDateString('en-IN')}\nCompany: ${companyName}\nFreelancer: ${freelancer.name} (${freelancer.email})\n\n1. Confidentiality & Anti-Data-Theft\nFreelancer agrees not to copy, export, sell, or share any company lead/client contact data with any third party.\n\n2. Commission Model\nModel: ${freelancer.commissionModel.replace(/_/g, ' ').toUpperCase()} — Rate: ${freelancer.commissionModel === 'percentage' ? `${freelancer.commissionRate}%` : `₹${freelancer.commissionRate}`}.\nCommission is credited upon administrator approval of qualified/converted leads.\n\n3. Independent Contractor\nFreelancer works as an independent partner and not a salaried employee.`;

    const contract = await Contract.create({
      contractNumber,
      title: `Freelancer NDA — ${freelancer.name}`,
      type: 'nda',
      tenantCompany: freelancer.tenantCompany || null,
      status: 'sent',
      value: freelancer.commissionRate || 0,
      content,
      customClientName: freelancer.name,
      customClientEmail: freelancer.email,
      publicToken,
      createdBy: req.user._id,
    });

    freelancer.ndaContract = contract._id;
    await freelancer.save();

    res.status(201).json({
      success: true,
      data: contract,
      sharePath: `/contract/${publicToken}`,
      message: 'Freelancer NDA & e-Sign link generated!',
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getPendingApprovals = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const query = await applyTenantScope(
      { freelancerCommissionStatus: 'pending_approval', isDeleted: { $ne: true } },
      req.user,
      'lead'
    );
    const leads = await Lead.find(query)
      .populate('freelancerId', 'name email referralCode commissionModel commissionRate')
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean();

    const data = leads.map((lead) => ({
      ...lead,
      suggestedCommission: lead.freelancerCommissionAmount || computeSuggestedCommission(lead.freelancerId, lead.value),
    }));
    res.json({ success: true, data, total: data.length });
  } catch (error) {
    sendError(res, error);
  }
};

exports.reviewLeadCommission = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    if (!mongoose.isValidObjectId(req.params.leadId)) {
      return res.status(400).json({ success: false, message: 'Invalid lead ID' });
    }
    const action = req.body?.action === 'reject' ? 'reject' : 'approve';
    const lQuery = await applyTenantScope({ _id: req.params.leadId, isDeleted: { $ne: true } }, req.user, 'lead');
    const lead = await Lead.findOne(lQuery);
    if (!lead || !lead.freelancerId) {
      return res.status(404).json({ success: false, message: 'Freelancer lead not found' });
    }
    if (lead.freelancerCommissionStatus === 'approved') {
      return res.status(400).json({ success: false, message: 'Commission already approved for this lead.' });
    }

    const freelancer = await Freelancer.findById(lead.freelancerId);
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    if (action === 'approve') {
      const amount = req.body?.amount !== undefined && req.body?.amount !== ''
        ? Math.max(0, Number(req.body.amount) || 0)
        : (lead.freelancerCommissionAmount || computeSuggestedCommission(freelancer, lead.value));
      lead.freelancerCommissionStatus = 'approved';
      lead.freelancerCommissionAmount = amount;
      lead.freelancerApprovedAt = new Date();
      lead.freelancerApprovedBy = req.user._id;
      await lead.save();

      freelancer.commissionEarned = (Number(freelancer.commissionEarned) || 0) + amount;
      await freelancer.save();

      return res.json({ success: true, data: { lead, freelancer }, message: `Approved ₹${amount.toLocaleString('en-IN')} commission for ${freelancer.name}!` });
    }

    lead.freelancerCommissionStatus = 'rejected';
    lead.freelancerCommissionAmount = 0;
    lead.freelancerApprovedAt = new Date();
    lead.freelancerApprovedBy = req.user._id;
    await lead.save();
    res.json({ success: true, data: { lead }, message: 'Commission request rejected.' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.recordFreelancerPayout = async (req, res) => {
  if (!assertAdminManager(req, res)) return;
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Payout amount must be greater than 0.' });
    }
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'freelancer');
    const freelancer = await Freelancer.findOne(query);
    if (!freelancer) return res.status(404).json({ success: false, message: 'Freelancer not found' });

    freelancer.payouts.push({
      amount,
      method: req.body?.method || 'upi',
      reference: String(req.body?.reference || '').trim(),
      notes: String(req.body?.notes || '').trim(),
      paidAt: req.body?.paidAt ? new Date(req.body.paidAt) : new Date(),
      addedBy: req.user._id,
    });
    freelancer.commissionPaid = (Number(freelancer.commissionPaid) || 0) + amount;
    await freelancer.save();

    res.status(201).json({ success: true, data: freelancer, message: 'Payout recorded successfully!' });
  } catch (error) {
    sendError(res, error);
  }
};

// ═══════════════════════════════════════════════════════
// SELF-SERVICE FREELANCER PORTAL ENDPOINTS (/me/*)
// ═══════════════════════════════════════════════════════

exports.getMyDashboard = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    const leads = await Lead.find({ freelancerId: freelancer._id, isDeleted: { $ne: true } })
      .select('source status freelancerCommissionStatus freelancerCommissionAmount followUpDate')
      .lean();

    const todayStr = new Date().toISOString().slice(0, 10);
    const stats = {
      totalLeads: leads.length,
      importedLeads: leads.filter((l) => l.source === 'freelancer').length,
      assignedLeads: leads.filter((l) => l.source !== 'freelancer').length,
      qualifiedLeads: leads.filter((l) => l.status === 'qualified').length,
      convertedLeads: leads.filter((l) => l.status === 'converted').length,
      pendingApprovals: leads.filter((l) => l.freelancerCommissionStatus === 'pending_approval').length,
      followUpsToday: leads.filter((l) => l.followUpDate && new Date(l.followUpDate).toISOString().slice(0, 10) === todayStr && !['converted', 'lost'].includes(l.status)).length,
      commissionEarned: Number(freelancer.commissionEarned) || 0,
      commissionPaid: Number(freelancer.commissionPaid) || 0,
      pendingPayout: Math.max(0, (Number(freelancer.commissionEarned) || 0) - (Number(freelancer.commissionPaid) || 0)),
    };

    res.json({ success: true, data: { freelancer, stats } });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getMyLeads = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    const { search = '', status = '' } = req.query;
    const query = { freelancerId: freelancer._id, isDeleted: { $ne: true } };
    if (status) query.status = status;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: rx }, { company: rx }, { phone: rx }, { email: rx }];
    }

    const rawLeads = await Lead.find(query)
      .select('name company phone email source status leadTemperature value currency followUpDate followUpTime lastRemark notes freelancerCommissionStatus freelancerCommissionAmount createdAt')
      .sort({ updatedAt: -1 })
      .limit(300)
      .lean();

    const data = rawLeads.map((l) => formatLeadForFreelancer(l, freelancer.maskContacts));
    res.json({ success: true, data, total: data.length, contactMasked: Boolean(freelancer.maskContacts) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.addMyLead = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    if (freelancer.status === 'blocked') {
      return res.status(403).json({ success: false, message: 'Your account is currently blocked.' });
    }
    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!name || (!phone && !email)) {
      return res.status(400).json({ success: false, message: 'Name and phone or email are required.' });
    }

    const dup = await findExistingDuplicateLead({ tenantCompany: freelancer.tenantCompany || null, phone, email });
    if (dup) {
      return res.status(409).json({ success: false, message: 'Duplicate lead: this phone or email already exists in the CRM.' });
    }

    const lead = await Lead.create({
      name,
      phone,
      email,
      company: String(req.body?.company || '').trim(),
      value: Number(req.body?.value) || 0,
      source: 'freelancer',
      status: 'new',
      freelancerId: freelancer._id,
      tenantCompany: freelancer.tenantCompany || null,
      createdBy: req.user._id,
      notes: req.body?.notes ? [{ content: String(req.body.notes).trim(), addedBy: req.user._id, addedAt: new Date() }] : [],
    });

    res.status(201).json({ success: true, data: formatLeadForFreelancer(lead, false), message: 'Lead submitted to your account!' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.importMyLeads = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    if (freelancer.status === 'blocked') {
      return res.status(403).json({ success: false, message: 'Your account is currently blocked.' });
    }
    const rows = Array.isArray(req.body?.leads) ? req.body.leads.slice(0, 500) : [];
    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'No leads provided to import.' });
    }

    let imported = 0;
    let duplicates = 0;
    let invalid = 0;
    const errors = [];

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i] || {};
      const name = String(r.name || '').trim();
      const phone = String(r.phone || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      if (!name || (!phone && !email)) {
        invalid += 1;
        continue;
      }
      const dup = await findExistingDuplicateLead({ tenantCompany: freelancer.tenantCompany || null, phone, email });
      if (dup) {
        duplicates += 1;
        continue;
      }
      try {
        await Lead.create({
          name,
          phone,
          email,
          company: String(r.company || '').trim(),
          value: Number(r.value) || 0,
          source: 'freelancer',
          status: 'new',
          freelancerId: freelancer._id,
          tenantCompany: freelancer.tenantCompany || null,
          createdBy: req.user._id,
          notes: r.notes ? [{ content: String(r.notes).trim(), addedBy: req.user._id, addedAt: new Date() }] : [],
        });
        imported += 1;
      } catch (e) {
        invalid += 1;
        errors.push(`Row ${i + 1}: ${e.message}`);
      }
    }

    res.status(201).json({
      success: true,
      summary: { imported, duplicates, invalid, total: rows.length },
      errors: errors.slice(0, 10),
      message: `Imported ${imported} lead(s) • ${duplicates} duplicate(s) skipped • ${invalid} invalid.`,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateMyLead = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    const lead = await Lead.findOne({ _id: req.params.leadId, freelancerId: freelancer._id, isDeleted: { $ne: true } });
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found in your account.' });

    const { content = '', outcome = '', status = '', nextFollowUpDate = null, nextFollowUpTime = '' } = req.body || {};
    const allowedStatuses = ['new', 'contacted', 'qualified', 'lost'];
    const nextStatus = allowedStatuses.includes(status) ? status : '';

    if (nextStatus === 'qualified' && lead.freelancerCommissionStatus === 'none') {
      lead.freelancerCommissionStatus = 'pending_approval';
      lead.freelancerCommissionAmount = computeSuggestedCommission(freelancer, lead.value);
    }

    if (content || nextFollowUpDate || nextStatus) {
      await recordLeadRemarkAndFollowUp({
        lead,
        user: req.user,
        content: content || (nextStatus ? `Status changed to ${nextStatus} by freelancer` : 'Follow-up updated'),
        remarkType: nextFollowUpDate ? 'followup' : 'remark',
        outcome,
        nextFollowUpDate,
        nextFollowUpTime,
        leadStatus: nextStatus,
        createFollowUpTask: Boolean(nextFollowUpDate),
      });
    } else {
      await lead.save();
    }

    const updated = await Lead.findById(lead._id).lean();
    res.json({
      success: true,
      data: formatLeadForFreelancer(updated, freelancer.maskContacts),
      message: nextStatus === 'qualified'
        ? 'Lead marked Qualified & sent to Admin for Commission Approval!'
        : 'Lead update saved!',
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.uploadMyDocument = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    if (!req.file) return res.status(400).json({ success: false, message: 'Please pick a file to upload.' });

    freelancer.documents.push({
      name: String(req.body?.name || req.file.originalname || 'Document').trim(),
      url: req.file.publicUrl || `/uploads/documents/${req.file.filename}`,
      category: req.body?.category || 'aadhaar',
      status: 'pending',
      remarks: '',
      size: req.file.size || 0,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
    });
    await freelancer.save();
    res.status(201).json({ success: true, data: freelancer.documents, message: 'Document uploaded for verification!' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateMyBankDetails = async (req, res) => {
  try {
    const freelancer = await getOwnFreelancer(req);
    freelancer.bankDetails = {
      bankName: String(req.body?.bankName || '').trim(),
      accountHolder: String(req.body?.accountHolder || '').trim(),
      accountNumber: String(req.body?.accountNumber || '').trim(),
      ifscCode: String(req.body?.ifscCode || '').trim().toUpperCase(),
      upiId: String(req.body?.upiId || '').trim(),
    };
    await freelancer.save();
    res.json({ success: true, data: freelancer.bankDetails, message: 'Payout details updated!' });
  } catch (error) {
    sendError(res, error);
  }
};

// ═══════════════════════════════════════════════════════
// PUBLIC REFERRAL LEAD CAPTURE (/api/public/freelancer-form/:code)
// ═══════════════════════════════════════════════════════

exports.getPublicFreelancerForm = async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const freelancer = await Freelancer.findOne({ referralCode: code, isDeleted: { $ne: true }, status: { $ne: 'blocked' } })
      .select('name referralCode tenantCompany')
      .lean();
    if (!freelancer) return res.status(404).json({ success: false, message: 'Invalid referral link.' });

    const company = freelancer.tenantCompany
      ? await Company.findById(freelancer.tenantCompany).select('name branding.companyDisplayName branding.logo').lean()
      : null;

    res.json({
      success: true,
      data: {
        partnerName: freelancer.name,
        referralCode: freelancer.referralCode,
        companyName: company?.branding?.companyDisplayName || company?.name || 'Radhix Partner',
        logo: company?.branding?.logo || '',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.submitPublicFreelancerLead = async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const freelancer = await Freelancer.findOne({ referralCode: code, isDeleted: { $ne: true }, status: { $ne: 'blocked' } });
    if (!freelancer) return res.status(404).json({ success: false, message: 'Invalid referral link.' });

    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!name || (!phone && !email)) {
      return res.status(400).json({ success: false, message: 'Please provide your name and phone number.' });
    }

    const dup = await findExistingDuplicateLead({ tenantCompany: freelancer.tenantCompany || null, phone, email });
    if (dup) {
      return res.status(200).json({ success: true, duplicate: true, message: 'Thank you! We already have your inquiry and our team will contact you soon.' });
    }

    await Lead.create({
      name,
      phone,
      email,
      company: String(req.body?.company || '').trim(),
      value: Number(req.body?.value) || 0,
      source: 'freelancer',
      status: 'new',
      freelancerId: freelancer._id,
      tenantCompany: freelancer.tenantCompany || null,
      notes: req.body?.notes ? [{ content: `Referral Form (${code}): ${String(req.body.notes).trim()}`, addedAt: new Date() }] : [],
    });

    res.status(201).json({ success: true, message: 'Inquiry submitted successfully! Our team will reach out shortly.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
