const mongoose = require('mongoose');
const CommissionRule = require('../models/CommissionRule');
const CommissionEntry = require('../models/CommissionEntry');
const Deal = require('../models/Deal');
const Invoice = require('../models/Invoice');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const calcCommission = (baseAmount, rule) => {
  const amt = Math.max(0, Number(baseAmount) || 0);
  if (amt < Number(rule.minAmount || 0)) return 0;
  return Math.round(((amt * Number(rule.ratePercent || 0)) / 100 + Number(rule.flatBonus || 0)) * 100) / 100;
};

exports.calcCommission = calcCommission;

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const [rules, entries] = await Promise.all([
      CommissionRule.find(scope).sort({ createdAt: -1 }).lean(),
      CommissionEntry.find(scope).populate('rule', 'name ratePercent triggerOn').sort({ createdAt: -1 }).limit(200).lean(),
    ]);

    const summary = entries.reduce(
      (acc, e) => {
        const val = Number(e.commissionAmount || 0);
        acc.total += val;
        if (e.status === 'accrued') acc.accrued += val;
        else if (e.status === 'approved') acc.approved += val;
        else if (e.status === 'paid') acc.paid += val;
        return acc;
      },
      { total: 0, accrued: 0, approved: 0, paid: 0, rulesCount: rules.length }
    );

    res.json({ success: true, data: { summary, rules, entries } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRule = async (req, res) => {
  try {
    const { name, appliesTo = 'sales', triggerOn = 'deal_won', ratePercent, minAmount = 0, flatBonus = 0 } = req.body || {};
    if (!name || ratePercent === undefined || Number(ratePercent) < 0) {
      return res.status(400).json({ success: false, message: 'Rule name and commission % are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const rule = await CommissionRule.create({
      company: companyId || null,
      name: String(name).trim(),
      appliesTo: ['sales', 'freelancer', 'all'].includes(appliesTo) ? appliesTo : 'sales',
      triggerOn: triggerOn === 'invoice_paid' ? 'invoice_paid' : 'deal_won',
      ratePercent: Math.min(100, Math.max(0, Number(ratePercent) || 0)),
      minAmount: Math.max(0, Number(minAmount) || 0),
      flatBonus: Math.max(0, Number(flatBonus) || 0),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Commission rule "${rule.name}" added!`, data: rule });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteRule = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await CommissionRule.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Rule not found.' });
    res.json({ success: true, message: 'Commission rule deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.runCalculation = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const companyId = await getTenantCompanyId(req.user);
    const rules = await CommissionRule.find({ ...scope, isActive: true }).lean();
    if (!rules.length) {
      return res.status(400).json({ success: false, message: 'Create at least one active commission rule first.' });
    }

    const dealScope = await applyTenantScope({ isDeleted: { $ne: true }, stage: { $in: ['closed-won', 'won', 'Closed Won'] } }, req.user, 'deal');
    const invScope = await applyTenantScope({ status: 'paid' }, req.user, 'default');
    const [wonDeals, paidInvoices] = await Promise.all([
      Deal.find(dealScope).populate('assignedTo', 'name').populate('createdBy', 'name').select('title name value assignedTo createdBy').limit(200).lean(),
      Invoice.find(invScope).populate('createdBy', 'name').select('invoiceNumber total createdBy').limit(200).lean(),
    ]);

    let created = 0;
    for (const rule of rules) {
      const records = rule.triggerOn === 'invoice_paid' ? paidInvoices : wonDeals;
      for (const rec of records) {
        const base = rule.triggerOn === 'invoice_paid' ? Number(rec.total || 0) : Number(rec.value || 0);
        const comm = calcCommission(base, rule);
        if (comm <= 0) continue;
        const referenceKey = `${rule._id}:${rule.triggerOn}:${rec._id}`;
        const label = rule.triggerOn === 'invoice_paid' ? `Invoice ${rec.invoiceNumber || rec._id}` : `Deal ${rec.title || rec.name || rec._id}`;
        const ownerUser = rule.triggerOn === 'invoice_paid' ? rec.createdBy : (rec.assignedTo || rec.createdBy);
        const result = await CommissionEntry.updateOne(
          { company: companyId || null, referenceKey },
          {
            $setOnInsert: {
              company: companyId || null,
              rule: rule._id,
              earnerName: ownerUser?.name || 'Sales Owner',
              earnerType: rule.appliesTo === 'freelancer' ? 'freelancer' : 'sales',
              userRef: ownerUser?._id || null,
              referenceKey,
              referenceLabel: label,
              baseAmount: base,
              commissionAmount: comm,
              status: 'accrued',
              createdBy: req.user._id,
            },
          },
          { upsert: true }
        );
        if (result.upsertedCount > 0) created += 1;
      }
    }

    res.json({ success: true, message: `Commission scan complete (${created} new payout entries accrued).`, data: { created } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateEntryStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const nextStatus = req.body?.status;
    if (!['accrued', 'approved', 'paid'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updated = await CommissionEntry.findOneAndUpdate(
      scoped,
      { $set: { status: nextStatus, paidAt: nextStatus === 'paid' ? new Date() : null } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ success: false, message: 'Entry not found.' });
    res.json({ success: true, message: `Entry marked as ${nextStatus}.`, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
