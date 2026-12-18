const crypto = require('crypto');
const mongoose = require('mongoose');
const OfferLetter = require('../../models/OfferLetter');
const JobApplication = require('../../models/JobApplication');
const { applyTenantScope } = require('../../utils/tenantHelper');
const { asyncHandler } = require('../../utils/asyncHandler');
const AppError = require('../../utils/AppError');
const emailService = require('../../utils/emailService');

const send = (res, data) => res.json({ success: true, data });
const requireId = id => {
  if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid record ID', 400);
  return id;
};

// Applications carry the workspace ID, including for older offers without a company field.
async function offerScope(req) {
  const filter = {};
  if (req.query?.applicationId) filter._id = requireId(req.query.applicationId);
  const query = await applyTenantScope(filter, req.user, 'default');
  const ids = await JobApplication.distinct('_id', query);
  return { application: { $in: ids } };
}

async function loadOffer(req) {
  const offer = await OfferLetter.findOne({ ...await offerScope(req), _id: requireId(req.params.id) });
  if (!offer) throw new AppError('Offer not found', 404);
  return offer;
}

function terms(body) {
  const allowed = ['salaryDetails', 'joiningDate', 'validUntil', 'probationPeriod',
    'noticePeriod', 'workingHours', 'policyReferences', 'additionalTerms', 'benefits'];
  const fields = Object.fromEntries(allowed.filter(key => body[key] !== undefined).map(key => [key, body[key]]));
  if (body.templateId !== undefined) fields.template = body.templateId || null;
  return fields;
}

const listOffers = own => asyncHandler(async (req, res) => {
  const query = await offerScope(req);
  if (own) query.createdBy = req.user._id;
  for (const key of ['status', 'department']) {
    if (req.query[key]) query[key] = String(req.query[key]);
  }
  send(res, await OfferLetter.find(query).select('-token').sort({ createdAt: -1 }));
});
exports.getMyOffers = listOffers(true);
exports.getOffers = listOffers(false);
exports.getOffer = asyncHandler(async (req, res) => {
  const offer = await loadOffer(req);
  await offer.populate('template', 'name');
  send(res, offer);
});

exports.createOffer = asyncHandler(async (req, res) => {
  const id = requireId(req.body.applicationId || req.body.application);
  const query = await applyTenantScope({ _id: id }, req.user, 'default');
  const candidate = await JobApplication.findOne(query).populate('jobPosting', 'title department location type');
  const job = candidate?.jobPosting;
  if (!job) throw new AppError('Application or job not found', 404);
  const offer = await OfferLetter.create({
    ...terms(req.body),
    application: candidate._id, jobPosting: job._id,
    candidateName: candidate.applicantName, candidateEmail: candidate.email,
    candidatePhone: candidate.phone, designation: job.title, department: job.department,
    location: job.location, employmentType: job.type,
    createdBy: req.user._id, status: 'draft',
    activities: [{ action: 'created', by: req.user._id }],
  });
  send(res.status(201), offer);
});

async function transition(req, allowed, fields, action) {
  const offer = await OfferLetter.findOneAndUpdate(
    { ...await offerScope(req), _id: requireId(req.params.id), status: { $in: allowed } },
    { $set: { ...fields, updatedAt: new Date() }, $push: { activities: { action, by: req.user._id } } },
    { new: true, runValidators: true }
  );
  if (!offer) throw new AppError('Offer unavailable or its status has changed. Refresh and try again.', 409);
  return offer;
}

exports.updateOffer = asyncHandler(async (req, res) => {
  send(res, await transition(req, ['draft', 'rejected_by_approver'],
    { ...terms(req.body), status: 'draft', generatedPDF: null }, 'edited'));
});
exports.submitForApproval = asyncHandler(async (req, res) => {
  send(res, await transition(req, ['draft'],
    { status: 'pending_approval', approvalRequestedAt: new Date() }, 'submitted_for_approval'));
});
exports.decideOffer = asyncHandler(async (req, res) => {
  const decision = req.body.decision || req.body.status;
  const accepted = ['approve', 'approved'].includes(decision);
  if (!accepted && !['reject', 'rejected_by_approver'].includes(decision)) {
    throw new AppError('Select approve or reject', 400);
  }
  const status = accepted ? 'approved' : 'rejected_by_approver';
  send(res, await transition(req, ['pending_approval'], {
    status, approvedBy: req.user._id, approvedAt: accepted ? new Date() : null,
    rejectionReason: accepted ? '' : req.body.rejectionReason,
  }, status));
});
exports.withdrawOffer = asyncHandler(async (req, res) => {
  send(res, await transition(req, ['draft', 'pending_approval', 'approved', 'sent', 'rejected_by_approver'],
    { status: 'withdrawn', token: null }, 'withdrawn'));
});

exports.generatePDF = asyncHandler(async (req, res) => {
  const offer = await loadOffer(req);
  const result = await require('../../utils/pdfGenerator').generateOfferLetterPDF(offer);
  offer.generatedPDF = { url: result.url, generatedAt: new Date() };
  await offer.save();
  res.json({ success: true, data: { ...offer.toObject(), pdfUrl: result.url }, pdf: result });
});

// A date-only expiry is inclusive of the entire calendar day.
const startToday = () => new Date(new Date().toISOString().slice(0, 10));
exports.sendOffer = asyncHandler(async (req, res) => {
  const token = crypto.randomBytes(32).toString('hex');
  const offer = await OfferLetter.findOneAndUpdate(
    { ...await offerScope(req), _id: requireId(req.params.id), status: 'approved', validUntil: { $gte: startToday() } },
    { $set: { status: 'sending', token, updatedAt: new Date() } }, { new: true, runValidators: true }
  );
  if (!offer) throw new AppError('Only approved, unexpired offers can be sent', 409);
  const pending = { _id: offer._id, status: 'sending', token };
  try {
    await emailService.sendOfferEmail(offer, token);
  } catch {
    await OfferLetter.updateOne(pending, { $set: { status: 'approved' }, $unset: { token: 1 } });
    throw new AppError('Email delivery failed. Check mail settings and retry.', 502);
  }
  const sent = await OfferLetter.findOneAndUpdate(pending, {
    $set: { status: 'sent', sentAt: new Date(), updatedAt: new Date() },
    $push: { activities: { action: 'sent', by: req.user._id } },
  }, { new: true });
  if (!sent) throw new AppError('Unable to confirm offer delivery', 409);
  send(res, sent);
});

const publicFields = 'candidateName candidateEmail designation department location employmentType salaryDetails joiningDate validUntil probationPeriod noticePeriod workingHours additionalTerms benefits status generatedPDF';
const publicQuery = req => ({ token: req.params.token, status: 'sent', validUntil: { $gte: startToday() } });

exports.getPublicOffer = asyncHandler(async (req, res) => {
  const offer = await OfferLetter.findOne(publicQuery(req)).select(publicFields);
  if (!offer) throw new AppError('Offer not found or link expired', 404);
  send(res, offer);
});
exports.respondToOffer = asyncHandler(async (req, res) => {
  const { action, accepted, rejectionReason, comments } = req.body;
  const choice = action ?? (typeof accepted === 'boolean' ? (accepted ? 'accept' : 'reject') : null);
  if (!['accept', 'reject'].includes(choice)) throw new AppError('Select accept or reject', 400);
  const status = choice === 'accept' ? 'accepted' : 'rejected_by_candidate';
  const updated = await OfferLetter.findOneAndUpdate(publicQuery(req), {
    $set: { status, respondedAt: new Date(), updatedAt: new Date(),
      candidateResponse: { accepted: choice === 'accept', rejectionReason, comments } },
    $push: { activities: { action: status } },
    $unset: { token: 1 },
  }, { new: true, runValidators: true }).select(publicFields);
  if (!updated) throw new AppError('Offer expired, withdrawn or already answered', 409);
  send(res, updated);
});

exports.createEmployeeFromOffer = asyncHandler(async (req, res) => {
  const offer = await loadOffer(req);
  if (offer.status !== 'accepted' || offer.employeeCreated) {
    throw new AppError('Select an accepted offer that has not been processed', 409);
  }
  req.params.id = String(offer.application);
  req.acceptedOfferId = offer._id;
  return require('./recruitmentController').hireApplicant(req, res);
});
