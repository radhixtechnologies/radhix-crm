const DndContact = require('../models/DndContact');
const TerritoryRule = require('../models/TerritoryRule');
const LoyaltyAccount = require('../models/LoyaltyAccount');
const EmployeeLoan = require('../models/EmployeeLoan');
const { computeLoyaltyTier } = require('../controllers/ecosystemController');

const normalizePhoneLast10 = (raw = '') => {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

const computeLoyaltyEarnPoints = (amount = 0) => Math.max(0, Math.floor((Number(amount) || 0) / 100));

const checkDiscountGuard = ({ maxAllowedPercent = 10, appliedPercent = 0 }) => {
  const limit = Math.max(0, Number(maxAllowedPercent) || 0);
  const applied = Math.max(0, Number(appliedPercent) || 0);
  return {
    allowed: applied <= limit,
    requiresApproval: applied > limit,
    excessPercent: Math.max(0, Math.round((applied - limit) * 100) / 100),
  };
};

const filterOutDndRecipients = async ({ companyId, recipients = [], channel = 'whatsapp' }) => {
  if (!companyId || !Array.isArray(recipients) || !recipients.length) {
    return { allowed: recipients, blockedCount: 0, blockedPhones: [] };
  }
  const dndRows = await DndContact.find({
    company: companyId,
    channel: { $in: ['all', channel] },
  }).select('phone').lean();
  if (!dndRows.length) return { allowed: recipients, blockedCount: 0, blockedPhones: [] };

  const blockedSet = new Set(dndRows.map((d) => normalizePhoneLast10(d.phone)).filter(Boolean));
  const allowed = [];
  const blockedPhones = [];
  for (const r of recipients) {
    const key = normalizePhoneLast10(r.phone);
    if (key && blockedSet.has(key)) blockedPhones.push(r.phone);
    else allowed.push(r);
  }
  return { allowed, blockedCount: blockedPhones.length, blockedPhones };
};

const resolveTerritoryRule = async ({ companyId, pincode }) => {
  const cleanPin = String(pincode || '').replace(/\D/g, '');
  if (!companyId || cleanPin.length < 3) return null;
  const rules = await TerritoryRule.find({ company: companyId, isActive: true }).lean();
  let best = null;
  for (const r of rules) {
    const prefix = String(r.pincodePrefix || '').replace(/\D/g, '');
    if (prefix && cleanPin.startsWith(prefix)) {
      if (!best || prefix.length > String(best.pincodePrefix || '').length) best = r;
    }
  }
  return best;
};

const awardLoyaltyPoints = async ({ companyId, customerName = 'Customer', phone = '', amount = 0, note = 'Invoice payment reward' }) => {
  const pts = computeLoyaltyEarnPoints(amount);
  const keyPhone = normalizePhoneLast10(phone);
  if (!companyId || pts <= 0 || (!keyPhone && !customerName)) return null;

  let wallet = keyPhone
    ? await LoyaltyAccount.findOne({ company: companyId, phone: new RegExp(`${keyPhone}$`) })
    : await LoyaltyAccount.findOne({ company: companyId, customerName });

  if (!wallet) {
    wallet = new LoyaltyAccount({
      company: companyId,
      customerName: String(customerName || 'Customer').trim(),
      phone: keyPhone || String(phone || '').trim(),
      pointsBalance: 0,
      lifetimeEarned: 0,
      lifetimeRedeemed: 0,
      tier: 'bronze',
      history: [],
    });
  }
  wallet.pointsBalance += pts;
  wallet.lifetimeEarned += pts;
  wallet.tier = computeLoyaltyTier(wallet.lifetimeEarned);
  wallet.history.push({ type: 'earn', points: pts, note });
  await wallet.save();
  return wallet;
};

const applyActiveLoanEmi = async ({ companyId, employeeId }) => {
  if (!companyId || !employeeId) return 0;
  const loans = await EmployeeLoan.find({
    company: companyId,
    employee: employeeId,
    status: 'active',
    remainingBalance: { $gt: 0 },
  });
  let totalEmi = 0;
  for (const loan of loans) {
    const cut = Math.min(loan.remainingBalance, Number(loan.monthlyEmi) || 0);
    if (cut <= 0) continue;
    loan.remainingBalance = Math.max(0, Math.round((loan.remainingBalance - cut) * 100) / 100);
    loan.paidEmis += 1;
    if (loan.remainingBalance <= 0) loan.status = 'closed';
    await loan.save();
    totalEmi += cut;
  }
  return Math.round(totalEmi * 100) / 100;
};

module.exports = {
  normalizePhoneLast10,
  computeLoyaltyEarnPoints,
  checkDiscountGuard,
  filterOutDndRecipients,
  resolveTerritoryRule,
  awardLoyaltyPoints,
  applyActiveLoanEmi,
};
