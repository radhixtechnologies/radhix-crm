const mongoose = require('mongoose');
const Partner = require('../../models/Partner');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

exports.getPartners = async (req, res) => {
  try {
    const { search = '', status = '' } = req.query;
    const baseQuery = await applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'partner');
    if (status) baseQuery.status = status;
    let query = baseQuery;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const searchClause = { $or: [{ name: rx }, { company: rx }, { email: rx }, { phone: rx }, { code: rx }] };
      query = { $and: [baseQuery, searchClause] };
    }

    const partners = await Partner.find(query).sort({ createdAt: -1 }).lean();
    const summary = partners.reduce(
      (acc, p) => {
        acc.totalPartners += 1;
        if (p.status === 'active') acc.activeCount += 1;
        acc.totalReferrals += Number(p.totalReferrals) || 0;
        acc.totalRevenue += Number(p.totalRevenueGenerated) || 0;
        acc.totalEarned += Number(p.commissionEarned) || 0;
        acc.totalPaid += Number(p.commissionPaid) || 0;
        return acc;
      },
      { totalPartners: 0, activeCount: 0, totalReferrals: 0, totalRevenue: 0, totalEarned: 0, totalPaid: 0 }
    );
    summary.totalPending = Math.max(0, summary.totalEarned - summary.totalPaid);

    res.json({ success: true, data: partners, total: partners.length, summary });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.createPartner = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const code = String(req.body?.code || `PRT${Math.random().toString(36).slice(2, 6)}`).trim().toUpperCase();
    const partner = await Partner.create({
      name: req.body.name,
      company: req.body.company || '',
      email: req.body.email || '',
      phone: req.body.phone || '',
      code,
      tier: req.body.tier || 'silver',
      commissionRate: Math.min(80, Math.max(0, Number(req.body.commissionRate) || 10)),
      status: req.body.status || 'active',
      totalReferrals: Number(req.body.totalReferrals) || 0,
      totalRevenueGenerated: Number(req.body.totalRevenueGenerated) || 0,
      commissionEarned: req.body.commissionEarned !== undefined
        ? Number(req.body.commissionEarned) || 0
        : Math.round(((Number(req.body.totalRevenueGenerated) || 0) * (Number(req.body.commissionRate) || 10)) / 100),
      notes: req.body.notes || '',
      tenantCompany: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: partner });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.updatePartner = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid partner ID' });
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'partner');
    const allowed = ['name', 'company', 'email', 'phone', 'code', 'tier', 'commissionRate', 'status', 'totalReferrals', 'totalRevenueGenerated', 'commissionEarned', 'notes'];
    const update = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    }
    const partner = await Partner.findOneAndUpdate(query, { $set: update }, { new: true });
    if (!partner) return res.status(404).json({ success: false, message: 'Partner not found' });
    res.json({ success: true, data: partner });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.recordPartnerPayout = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid partner ID' });
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, message: 'Amount must be greater than 0' });

    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'partner');
    const partner = await Partner.findOne(query);
    if (!partner) return res.status(404).json({ success: false, message: 'Partner not found' });

    partner.payouts.push({
      amount,
      reference: req.body?.reference || '',
      method: req.body?.method || 'bank_transfer',
      notes: req.body?.notes || '',
      paidAt: req.body?.paidAt ? new Date(req.body.paidAt) : new Date(),
      addedBy: req.user._id,
    });
    partner.commissionPaid = (Number(partner.commissionPaid) || 0) + amount;
    await partner.save();

    res.status(201).json({ success: true, data: partner, message: 'Partner payout recorded!' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.deletePartner = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid partner ID' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'partner');
    const partner = await Partner.findOneAndUpdate(query, { isDeleted: true }, { new: true });
    if (!partner) return res.status(404).json({ success: false, message: 'Partner not found' });
    res.json({ success: true, message: 'Partner deleted' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};
