const mongoose = require('mongoose');
const SalesPlaybook = require('../../models/SalesPlaybook');
const PriceBookItem = require('../../models/PriceBookItem');
const TerritoryRule = require('../../models/TerritoryRule');
const Lead = require('../../models/Lead');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const normalizePhoneKey = (phone = '') => {
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

const findDuplicateGroups = (leads = []) => {
  const byKey = new Map();
  for (const lead of leads) {
    const phoneKey = normalizePhoneKey(lead.phone);
    const emailKey = String(lead.email || '').trim().toLowerCase();
    const keys = [];
    if (phoneKey) keys.push(`tel:${phoneKey}`);
    if (emailKey && emailKey.includes('@')) keys.push(`mail:${emailKey}`);
    for (const k of keys) {
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(lead);
    }
  }
  const seen = new Set();
  const groups = [];
  for (const [key, list] of byKey.entries()) {
    if (list.length < 2) continue;
    const ids = list.map((l) => String(l._id)).sort().join('|');
    if (seen.has(ids)) continue;
    seen.add(ids);
    groups.push({ matchKey: key, count: list.length, leads: list });
  }
  return groups;
};

exports.findDuplicateGroups = findDuplicateGroups;

// Playbooks & Objection Battlecards
exports.listPlaybooks = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const items = await SalesPlaybook.find(scope).sort({ createdAt: -1 }).limit(150).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPlaybook = async (req, res) => {
  try {
    const { title, category = 'objection', stage = 'all', industry = 'general', objectionPrompt = '', responseScript, maxDiscountPercent = 10 } = req.body || {};
    if (!title || !responseScript) return res.status(400).json({ success: false, message: 'Title and response script are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const doc = await SalesPlaybook.create({
      company: companyId || null,
      title: String(title).trim(),
      category,
      stage: String(stage || 'all').trim(),
      industry: String(industry || 'general').trim(),
      objectionPrompt: String(objectionPrompt || '').trim(),
      responseScript: String(responseScript).trim(),
      maxDiscountPercent: Math.max(0, Math.min(100, Number(maxDiscountPercent) || 0)),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Playbook added!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePlaybook = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await SalesPlaybook.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Playbook not found.' });
    res.json({ success: true, message: 'Playbook deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Price Books & Discount Guard
exports.listPriceBook = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const items = await PriceBookItem.find(scope).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPriceBookItem = async (req, res) => {
  try {
    const { sku, name, category = 'General', hsnSac = '998314', taxRate = 18, retailPrice = 0, wholesalePrice = 0, distributorPrice = 0, maxDiscountPercent = 10 } = req.body || {};
    if (!sku || !name) return res.status(400).json({ success: false, message: 'SKU and product name are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const doc = await PriceBookItem.create({
      company: companyId || null,
      sku: String(sku).trim().toUpperCase(),
      name: String(name).trim(),
      category: String(category || 'General').trim(),
      hsnSac: String(hsnSac || '998314').trim(),
      taxRate: Math.max(0, Math.min(50, Number(taxRate) || 0)),
      retailPrice: Math.max(0, Number(retailPrice) || 0),
      wholesalePrice: Math.max(0, Number(wholesalePrice) || 0),
      distributorPrice: Math.max(0, Number(distributorPrice) || 0),
      maxDiscountPercent: Math.max(0, Math.min(80, Number(maxDiscountPercent) || 0)),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Price book item added!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePriceBookItem = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await PriceBookItem.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Item not found.' });
    res.json({ success: true, message: 'Price book item removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Smart Duplicate Leads Finder & 1-Click Merger
exports.getDuplicateLeads = async (req, res) => {
  try {
    const scope = await applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'lead');
    const leads = await Lead.find(scope)
      .select('name phone email company source status estimatedValue reInquiryCount createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .limit(500)
      .lean();
    const groups = findDuplicateGroups(leads);
    res.json({ success: true, data: groups });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.mergeDuplicateLeads = async (req, res) => {
  try {
    const { primaryLeadId, duplicateLeadId } = req.body || {};
    if (!mongoose.isValidObjectId(primaryLeadId) || !mongoose.isValidObjectId(duplicateLeadId) || String(primaryLeadId) === String(duplicateLeadId)) {
      return res.status(400).json({ success: false, message: 'Choose two distinct valid leads to merge.' });
    }
    const [primary, duplicate] = await Promise.all([
      Lead.findOne(await applyTenantScope({ _id: primaryLeadId, isDeleted: { $ne: true } }, req.user, 'lead')),
      Lead.findOne(await applyTenantScope({ _id: duplicateLeadId, isDeleted: { $ne: true } }, req.user, 'lead')),
    ]);
    if (!primary || !duplicate) {
      return res.status(404).json({ success: false, message: 'One or both leads were not found in your workspace.' });
    }

    if (!primary.email && duplicate.email) primary.email = duplicate.email;
    if (!primary.phone && duplicate.phone) primary.phone = duplicate.phone;
    if (!primary.company && duplicate.company) primary.company = duplicate.company;
    if ((Number(duplicate.estimatedValue) || 0) > (Number(primary.estimatedValue) || 0)) {
      primary.estimatedValue = duplicate.estimatedValue;
    }

    const mergedNotes = Array.isArray(duplicate.notes) ? duplicate.notes : [];
    primary.notes = [
      ...(Array.isArray(primary.notes) ? primary.notes : []),
      ...mergedNotes,
      { content: `[Merged from duplicate lead "${duplicate.name}" (${duplicate.phone || duplicate.email || duplicate._id})]`, addedBy: req.user._id },
    ];
    primary.reInquiryCount = (Number(primary.reInquiryCount) || 0) + (Number(duplicate.reInquiryCount) || 0) + 1;
    await primary.save();

    duplicate.isDeleted = true;
    duplicate.status = 'lost';
    await duplicate.save();

    res.json({ success: true, message: `Merged "${duplicate.name}" into "${primary.name}" safely!`, data: primary });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// Territory & Pincode Auto-Routing
exports.listTerritories = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const items = await TerritoryRule.find(scope).sort({ pincodePrefix: 1 }).limit(200).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createTerritory = async (req, res) => {
  try {
    const { region, state = '', pincodePrefix, branchName = '', assigneeName } = req.body || {};
    if (!region || !pincodePrefix || !assigneeName) {
      return res.status(400).json({ success: false, message: 'Region, pincode prefix, and assignee name are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await TerritoryRule.create({
      company: companyId || null,
      region: String(region).trim(),
      state: String(state || '').trim(),
      pincodePrefix: String(pincodePrefix).replace(/\D/g, '').slice(0, 6),
      branchName: String(branchName || '').trim(),
      assigneeName: String(assigneeName).trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Territory rule saved!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteTerritory = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await TerritoryRule.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Rule not found.' });
    res.json({ success: true, message: 'Territory rule removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
