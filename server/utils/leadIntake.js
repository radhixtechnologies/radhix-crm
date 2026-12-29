const mongoose = require('mongoose');
const Company = require('../models/Company');
const Lead = require('../models/Lead');
const Employee = require('../models/Employee');
const Notification = require('../models/Notification');
const { recordLeadRemarkAndFollowUp } = require('./followUpSync');
const { emitTenantEvent } = require('./realtimeHub');
const { dispatchOutboundEvent } = require('./outboundDispatcher');
const { resolveTerritoryRule } = require('./ecosystemHooks');

const normalizePhoneDigits10 = (rawPhone) => {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
};

const findExistingDuplicateLead = async ({ tenantCompany = null, phone = '', email = '', excludeId = null }) => {
  const orConditions = [];
  const digits10 = normalizePhoneDigits10(phone);
  if (digits10 && digits10.length >= 7) {
    const flexiblePattern = digits10.split('').join('[\\s\\-\\(\\)\\.]*');
    orConditions.push({ phone: { $regex: `${flexiblePattern}\\s*$` } });
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanEmail) {
    orConditions.push({ email: new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  }
  if (orConditions.length === 0) return null;

  const query = {
    isDeleted: { $ne: true },
    tenantCompany: tenantCompany || null,
    $or: orConditions,
  };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return Lead.findOne(query).sort({ updatedAt: -1 });
};

const pickRoundRobinSalesEmployee = async ({ companyId = null }) => {
  if (!companyId || !mongoose.isValidObjectId(companyId)) return null;
  const salesPool = await Employee.find({
    company: companyId,
    status: 'active',
    deletedAt: null,
    department: { $regex: /sales/i },
  })
    .sort({ employeeId: 1, createdAt: 1 })
    .select('_id user employeeId department')
    .lean();

  if (!salesPool || salesPool.length === 0) return null;

  let slot = 0;
  if (companyId) {
    const updatedCompany = await Company.findByIdAndUpdate(
      companyId,
      { $inc: { 'leadRouting.lastAssignedIndex': 1 } },
      { new: true }
    ).lean();
    const rawIdx = updatedCompany?.leadRouting?.lastAssignedIndex ?? 0;
    slot = ((rawIdx % salesPool.length) + salesPool.length) % salesPool.length;
  }

  return salesPool[slot];
};

const handleDuplicateReInquiry = async ({ existingLead, sourceLabel = 'Inbound', summaryNote = '', actorUser = null }) => {
  existingLead.reInquiryCount = (existingLead.reInquiryCount || 0) + 1;
  existingLead.lastInquiryAt = new Date();
  existingLead.lastActivityDate = new Date();

  const remarkText = summaryNote
    ? `[Re-inquiry #${existingLead.reInquiryCount} via ${sourceLabel}] ${summaryNote}`
    : `Duplicate protection matched existing lead on new ${sourceLabel} inquiry (#${existingLead.reInquiryCount}).`;

  await recordLeadRemarkAndFollowUp({
    lead: existingLead,
    user: actorUser || { _id: existingLead.createdBy || null, name: `Lead Router (${sourceLabel})` },
    content: remarkText,
    remarkType: 'remark',
    createFollowUpTask: false,
  });

  if (existingLead.assignedTo) {
    const emp = await Employee.findById(existingLead.assignedTo).select('user').lean();
    if (emp?.user) {
      Notification.create({
        user: emp.user,
        title: `🔁 Re-Inquiry from ${existingLead.name}`,
        message: `${existingLead.name} submitted again via ${sourceLabel}.`,
        type: 'info',
        actionUrl: `/sales/leads/${existingLead._id}`,
      }).catch(() => {});
    }
  }

  emitTenantEvent(existingLead.tenantCompany, 'lead.reinquiry', {
    leadId: existingLead._id,
    name: existingLead.name,
    source: sourceLabel,
    reInquiryCount: existingLead.reInquiryCount,
    actionUrl: `/sales/leads/${existingLead._id}`,
  });

  return existingLead;
};

const pickFirstNonEmpty = (...values) => {
  for (const val of values) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
};

const parseExternalLeadPayload = (provider = 'custom', rawBody = {}) => {
  const prov = String(provider || 'custom').toLowerCase();
  const body = rawBody?.RESPONSE && typeof rawBody.RESPONSE === 'object' ? rawBody.RESPONSE : rawBody || {};

  const prefix = pickFirstNonEmpty(body.prefix, body.salutation);
  const firstLast = `${pickFirstNonEmpty(body.first_name, body.firstName)} ${pickFirstNonEmpty(body.last_name, body.lastName)}`.trim();
  const rawName = pickFirstNonEmpty(
    body.SENDER_NAME,
    body.sender_name,
    body.full_name,
    body.fullName,
    body.name,
    body['your-name'],
    firstLast
  );
  const name = rawName && prefix && !rawName.toLowerCase().startsWith(prefix.toLowerCase())
    ? `${prefix} ${rawName}`.trim()
    : rawName;

  // Prefer mobile over phone (Justdial sends both `mobile` and optional landline `phone`)
  const phone = pickFirstNonEmpty(
    body.SENDER_MOBILE,
    body.SENDER_MOBILE_ALT,
    body.sender_mobile,
    body.mobile,
    body.phone,
    body.phone_number,
    body.tel,
    body['your-phone']
  );
  const email = pickFirstNonEmpty(
    body.SENDER_EMAIL,
    body.sender_email,
    body.email,
    body['your-email']
  ).toLowerCase();
  const company = pickFirstNonEmpty(
    body.SENDER_COMPANY,
    body.sender_co,
    body.company,
    body.company_name
  );
  const industry = pickFirstNonEmpty(body.category, body.industry, body.QUERY_MCAT_NAME, body.leadtype);
  const area = pickFirstNonEmpty(body.area, body.brancharea);
  const city = pickFirstNonEmpty(body.SENDER_CITY, body.city);
  const locationParts = [area, city, pickFirstNonEmpty(body.pincode, body.branchpin)].filter(Boolean);
  const locationText = [...new Set(locationParts)].join(', ');

  const productOrSubject = pickFirstNonEmpty(
    body.QUERY_PRODUCT_NAME,
    body.product_name,
    body.SUBJECT,
    body.subject,
    body.category
  );
  const message = pickFirstNonEmpty(
    body.QUERY_MESSAGE,
    body.message,
    body['your-message'],
    body.requirement,
    body.comments
  );
  const externalId = pickFirstNonEmpty(body.UNIQUE_QUERY_ID, body.leadid, body.parentid, body.id);
  const leadType = pickFirstNonEmpty(body.leadtype);
  const callTime = [pickFirstNonEmpty(body.date), pickFirstNonEmpty(body.time)].filter(Boolean).join(' ');

  const allowedSource = ['indiamart', 'justdial', 'tradeindia', 'website', 'meta', 'webhook'].includes(prov)
    ? prov
    : prov === 'wordpress' || prov === 'elementor'
      ? 'website'
      : 'webhook';

  const noteParts = [];
  if (externalId) noteParts.push(`Ref ID: ${externalId}`);
  if (leadType) noteParts.push(`Type: ${leadType}`);
  if (productOrSubject) noteParts.push(`Inquiry For: ${productOrSubject}`);
  if (locationText) noteParts.push(`Location: ${locationText}`);
  if (callTime) noteParts.push(`Time: ${callTime}`);
  if (body.dncmobile !== undefined && String(body.dncmobile) === '1') noteParts.push('DNC Mobile: Yes');
  if (message) noteParts.push(`Details: ${message}`);

  return {
    name: name || phone || email || `${prov.toUpperCase()} Lead`,
    phone,
    email,
    company,
    industry,
    source: allowedSource,
    externalId,
    notesText: noteParts.join(' | '),
  };
};

const intakeLeadWithRouting = async ({
  leadFields,
  companyId = null,
  sourceLabel = 'CRM',
  actorUser = null,
  summaryNote = '',
  skipDuplicateGuard = false,
  skipRoundRobin = false,
}) => {
  const company = companyId
    ? await Company.findById(companyId)
    : await Company.findOne().sort({ createdAt: 1 });

  const effectiveCompanyId = leadFields.tenantCompany || company?._id || null;
  const routing = company?.leadRouting || {};

  if (!skipDuplicateGuard && routing.duplicateGuardEnabled !== false) {
    const existing = await findExistingDuplicateLead({
      tenantCompany: effectiveCompanyId,
      phone: leadFields.phone,
      email: leadFields.email,
    });
    if (existing) {
      if (leadFields.metaLeadId && !existing.metaLeadId) {
        existing.metaLeadId = leadFields.metaLeadId;
      }
      if (leadFields.metaAttribution && !existing.metaAttribution?.formId) {
        existing.metaAttribution = { ...(existing.metaAttribution || {}), ...leadFields.metaAttribution };
      }
      await handleDuplicateReInquiry({
        existingLead: existing,
        sourceLabel,
        summaryNote,
        actorUser,
      });
      return { isDuplicate: true, lead: existing, roundRobinAssigned: false };
    }
  }

  let roundRobinAssigned = false;
  if (!leadFields.assignedTo && !skipRoundRobin && effectiveCompanyId) {
    const rawPin = leadFields.pincode || leadFields.zipCode || leadFields.address?.zipCode || '';
    const territory = rawPin ? await resolveTerritoryRule({ companyId: effectiveCompanyId, pincode: rawPin }).catch(() => null) : null;
    if (territory?.assignedTo) {
      const empByUser = await Employee.findOne({ company: effectiveCompanyId, user: territory.assignedTo, deletedAt: null }).select('_id').lean();
      if (empByUser) leadFields.assignedTo = empByUser._id;
    }
  }
  if (!leadFields.assignedTo && !skipRoundRobin && routing.roundRobinEnabled && effectiveCompanyId) {
    const picked = await pickRoundRobinSalesEmployee({ companyId: effectiveCompanyId });
    if (picked) {
      leadFields.assignedTo = picked._id;
      roundRobinAssigned = true;
    }
  }

  const created = await Lead.create({
    ...leadFields,
    tenantCompany: effectiveCompanyId,
    lastInquiryAt: new Date(),
  });

  if (roundRobinAssigned && created.assignedTo) {
    const emp = await Employee.findById(created.assignedTo).select('user').lean();
    if (emp?.user) {
      Notification.create({
        user: emp.user,
        title: `🎯 New ${sourceLabel} Lead Assigned`,
        message: `${created.name} (${created.phone || created.email || 'No contact'}) auto-assigned via Round-Robin.`,
        type: 'info',
        actionUrl: `/sales/leads/${created._id}`,
      }).catch(() => {});
    }
  }

  emitTenantEvent(effectiveCompanyId, 'lead.created', {
    leadId: created._id,
    name: created.name,
    source: sourceLabel,
    actionUrl: `/sales/leads/${created._id}`,
  });

  if (effectiveCompanyId) {
    dispatchOutboundEvent(effectiveCompanyId, 'lead.created', {
      leadId: created._id,
      name: created.name,
      phone: created.phone || '',
      email: created.email || '',
      source: sourceLabel,
    }).catch(() => {});
  }

  return { isDuplicate: false, lead: created, roundRobinAssigned };
};

module.exports = {
  normalizePhoneDigits10,
  findExistingDuplicateLead,
  pickRoundRobinSalesEmployee,
  handleDuplicateReInquiry,
  parseExternalLeadPayload,
  intakeLeadWithRouting,
};
