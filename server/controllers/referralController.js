const crypto = require('crypto');
const ReferralCode = require('../models/ReferralCode');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const buildCode = (name = 'RDX') => {
  const prefix = String(name).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'RDX';
  return `${prefix}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
};

exports.getMyReferral = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const codes = await ReferralCode.find(scope).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: codes });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.generateReferral = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const existing = await ReferralCode.findOne({ owner: req.user._id, company: companyId || null }).lean();
    if (existing) {
      return res.json({ success: true, message: 'Your referral code is already active.', data: existing });
    }
    const custom = String(req.body?.customCode || '').replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 18);
    const code = custom.length >= 4 ? custom : buildCode(req.user?.name || 'RDX');
    const created = await ReferralCode.create({
      company: companyId || null,
      owner: req.user._id,
      code,
      commissionRate: 15,
    });
    res.status(201).json({ success: true, message: `Referral link ready! Code: ${created.code}`, data: created });
  } catch (error) {
    const msg = error?.code === 11000 ? 'That referral code is already taken. Try another.' : error.message;
    res.status(400).json({ success: false, message: msg });
  }
};

exports.claimPayout = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const rec = await ReferralCode.findOne({ owner: req.user._id, company: companyId || null });
    if (!rec) return res.status(404).json({ success: false, message: 'Generate a referral link first.' });
    const available = Math.max(0, Number(rec.earningsTotal || 0) - Number(rec.payoutsClaimed || 0));
    if (available <= 0) {
      return res.status(400).json({ success: false, message: 'No withdrawable referral balance yet.' });
    }
    rec.payoutsClaimed = rec.earningsTotal;
    await rec.save();
    res.json({ success: true, message: `Payout request submitted for ₹${available.toLocaleString('en-IN')}!`, data: rec });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Public click tracker before protect
exports.trackReferralClick = async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ success: false, message: 'Code required.' });
    const updated = await ReferralCode.findOneAndUpdate(
      { code, isActive: true },
      { $inc: { clicks: 1 } },
      { new: true }
    ).select('code clicks commissionRate').lean();
    if (!updated) return res.status(404).json({ success: false, message: 'Referral code not found.' });
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
