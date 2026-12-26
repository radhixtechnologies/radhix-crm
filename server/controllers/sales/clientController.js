const mongoose = require('mongoose');
const Client = require('../../models/Client');
const Deal = require('../../models/Deal');
const Contact = require('../../models/Contact');
const Lead = require('../../models/Lead');
const Proposal = require('../../models/Proposal');
const Quotation = require('../../models/Quotation');
const Invoice = require('../../models/Invoice');
const Payment = require('../../models/Payment');
const FollowUp = require('../../models/FollowUp');
const {
  applyTenantScope,
  getTenantCompanyId,
  isTeamManagerOrAdmin,
  intersectQuery,
  resolveOwnAssigneeIds,
} = require('../../utils/tenantHelper');
const { removeTenantUploadByUrl } = require('../../utils/tenantStorage');
const { computeClientFinancials, syncClientRevenue, getClientFinancialMap } = require('../../utils/clientFinancials');
const { sanitizeCustomFields } = require('../../utils/customFieldSanitizer');

const buildClientAccessQuery = async (baseQuery, user) => {
  let query = { ...(baseQuery || {}) };
  if (!isTeamManagerOrAdmin(user)) {
    const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
    const ownershipFilter = ownUserId
      ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
      : { assignedTo: { $in: assigneeIds } };
    query = intersectQuery(query, ownershipFilter);
  }
  return applyTenantScope(query, user, 'client');
};

const sendError = (res, error) => res.status(error.statusCode || 500).json({
  success: false,
  ...(error.code ? { code: error.code } : {}),
  ...(error.activeDealsCount !== undefined ? { activeDealsCount: error.activeDealsCount } : {}),
  ...(error.blockedClients ? { blockedClients: error.blockedClients } : {}),
  message: error.message,
});

const cleanupClientReferences = async (clientIds) => {
  const ids = Array.isArray(clientIds) ? clientIds : [clientIds];
  if (ids.length === 0) return;

  await Promise.allSettled([
    Deal.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    Contact.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    Lead.updateMany({ convertedToClient: { $in: ids } }, { $set: { convertedToClient: null } }),
    Proposal.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    Quotation.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    FollowUp.deleteMany({ type: 'client', relatedId: { $in: ids } }),
  ]);
};

const ALLOWED_UPDATE_FIELDS = [
  'name',
  'email',
  'phone',
  'company',
  'gstin',
  'pan',
  'stateCode',
  'industry',
  'address',
  'status',
  'assignedTo',
  'customFields',
];

const populateClientDetail = (query) => query
  .populate({
    path: 'assignedTo',
    select: 'user employeeId department designation',
    populate: { path: 'user', select: 'name email' },
  })
  .populate('notes.addedBy', 'name email')
  .populate('documents.uploadedBy', 'name email')
  .populate('assets.addedBy', 'name email')
  .populate({
    path: 'linkedDeals',
    match: { isDeleted: { $ne: true } },
    select: 'title name stage status value currency expectedCloseDate wonDate createdAt',
  });

const buildQuery = async (req) => {
  const { page = 1, limit = 10, search, status, assignedTo, owner, sortBy } = req.query;
  let query = {};
  if (search) {
    const safeSearch = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (safeSearch) {
      query.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { phone: { $regex: safeSearch, $options: 'i' } },
        { company: { $regex: safeSearch, $options: 'i' } },
        { industry: { $regex: safeSearch, $options: 'i' } },
        { gstin: { $regex: safeSearch, $options: 'i' } },
      ];
    }
  }
  if (status) query.status = status;
  const ownerFilter = assignedTo || owner;
  if (isTeamManagerOrAdmin(req.user) && ownerFilter && ownerFilter !== 'all') {
    if (ownerFilter === 'unassigned') {
      query.assignedTo = null;
    } else if (mongoose.isValidObjectId(ownerFilter)) {
      query.assignedTo = ownerFilter;
    }
  }
  query = await buildClientAccessQuery(query, req.user);
  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    'revenue-high': { totalRevenue: -1, createdAt: -1 },
    'name-asc': { name: 1 },
  };
  return {
    query,
    sortSpec: sortMap[sortBy] || { createdAt: -1 },
    page: Math.max(1, Number(page) || 1),
    limit: Math.min(200, Math.max(1, Number(limit) || 10)),
  };
};

exports.getClients = async (req, res) => {
  try {
    const { query, sortSpec, page, limit } = await buildQuery(req);
    const [clients, total, summaryAgg] = await Promise.all([
      Client.find(query)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'assignedTo',
          select: 'user employeeId department',
          populate: { path: 'user', select: 'name email' },
        })
        .lean(),
      Client.countDocuments(query),
      Client.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            totalClients: { $sum: 1 },
            activeCount: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            prospectCount: { $sum: { $cond: [{ $eq: ['$status', 'prospect'] }, 1, 0] } },
            inactiveCount: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } },
            totalRevenue: { $sum: { $ifNull: ['$totalRevenue', 0] } },
          },
        },
      ]),
    ]);

    const finMap = await getClientFinancialMap(clients.map((c) => c._id));
    const data = clients.map((c) => {
      const fin = finMap.get(String(c._id)) || {
        totalInvoiced: 0,
        totalPaid: c.totalRevenue || 0,
        totalPending: 0,
        invoiceCount: 0,
      };
      return {
        ...c,
        totalRevenue: fin.totalPaid,
        financialSummary: fin,
        assetsCount: Array.isArray(c.assets) ? c.assets.length : 0,
        documentsCount: Array.isArray(c.documents) ? c.documents.length : 0,
      };
    });

    const summary = summaryAgg[0] || {
      totalClients: 0,
      activeCount: 0,
      prospectCount: 0,
      inactiveCount: 0,
      totalRevenue: 0,
    };

    res.json({ success: true, data, total, page, pages: Math.ceil(total / limit), summary });
  } catch (e) {
    sendError(res, e);
  }
};

exports.getClient = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const clientDoc = await populateClientDetail(Client.findOne(query)).lean();
    if (!clientDoc) return res.status(404).json({ success: false, message: 'Client not found' });

    const [financials, quotations, proposals, directDeals] = await Promise.all([
      computeClientFinancials(clientDoc._id),
      Quotation.find({ client: clientDoc._id, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .select('quotationNumber quotationName status currency grandTotal total quotationDate priceValidUntil pdfUrl convertedToInvoice')
        .lean(),
      Proposal.find({ client: clientDoc._id, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .select('proposalNumber title status total createdAt pdfUrl')
        .lean(),
      Deal.find({ client: clientDoc._id, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .select('title name stage status value currency expectedCloseDate wonDate createdAt')
        .lean(),
    ]);

    const mergedDealsMap = new Map();
    [...(clientDoc.linkedDeals || []), ...directDeals].forEach((d) => {
      if (d && d._id) mergedDealsMap.set(String(d._id), d);
    });

    res.json({
      success: true,
      data: {
        ...clientDoc,
        totalRevenue: financials.totalPaid,
        linkedDeals: [...mergedDealsMap.values()],
        financials: {
          totalInvoiced: financials.totalInvoiced,
          totalPaid: financials.totalPaid,
          totalPending: financials.totalPending,
          totalOverdue: financials.totalOverdue,
          invoiceCount: financials.invoiceCount,
          paidInvoiceCount: financials.paidInvoiceCount,
          pendingInvoiceCount: financials.pendingInvoiceCount,
          totalDealValue: financials.totalDealValue,
          wonDealValue: financials.wonDealValue,
        },
        invoices: financials.invoices,
        payments: financials.payments,
        quotations,
        proposals,
      },
    });
  } catch (e) {
    sendError(res, e);
  }
};

exports.createClient = async (req, res) => {
  try {
    const body = { ...(req.body || {}) };
    delete body.tenantCompany;
    delete body.createdBy;
    delete body.totalRevenue;
    if (body.customFields !== undefined) {
      body.customFields = sanitizeCustomFields(body.customFields);
    }
    const isManager = isTeamManagerOrAdmin(req.user);
    const { ownEmpId } = await resolveOwnAssigneeIds(req.user);
    if (!isManager) {
      body.assignedTo = ownEmpId || undefined;
    } else if (!body.assignedTo && ownEmpId) {
      body.assignedTo = ownEmpId;
    }
    const companyId = await getTenantCompanyId(req.user);
    const data = await Client.create({
      ...body,
      company: body.company || '',
      tenantCompany: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data });
  } catch (e) {
    sendError(res, e);
  }
};

exports.updateClient = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const isManager = isTeamManagerOrAdmin(req.user);
    const updates = { updatedAt: new Date() };
    for (const field of ALLOWED_UPDATE_FIELDS) {
      if (field === 'assignedTo' && !isManager) continue;
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        updates[field] = field === 'customFields'
          ? sanitizeCustomFields(req.body[field])
          : req.body[field];
      }
    }
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const data = await populateClientDetail(
      Client.findOneAndUpdate(query, updates, { new: true, runValidators: true })
    );
    if (!data) return res.status(404).json({ success: false, message: 'Client not found' });
    res.json({ success: true, data });
  } catch (e) {
    sendError(res, e);
  }
};

exports.deleteClient = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const force = req.query.force === 'true' || req.body?.force === true;
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const data = await Client.findOne(query);
    if (!data) return res.status(404).json({ success: false, message: 'Client not found' });

    const activeDeals = await Deal.countDocuments(await applyTenantScope({
      client: data._id,
      status: 'open',
      isDeleted: { $ne: true },
    }, req.user, 'deal'));

    if (activeDeals > 0 && !force) {
      return res.status(400).json({
        success: false,
        code: 'ACTIVE_DEALS_EXIST',
        activeDealsCount: activeDeals,
        message: `Cannot delete client "${data.name}". There are ${activeDeals} active deal(s) associated with this client.`,
      });
    }

    data._forceDelete = true;
    await data.deleteOne();
    await cleanupClientReferences([data._id]);
    res.json({ success: true, message: 'Client deleted' });
  } catch (e) {
    sendError(res, e);
  }
};

exports.bulkDeleteClients = async (req, res) => {
  try {
    const { clientIds, force = false } = req.body || {};
    if (!Array.isArray(clientIds) || clientIds.length === 0) {
      return res.status(400).json({ success: false, message: 'clientIds array is required' });
    }

    const validIds = [...new Set(clientIds.filter((id) => mongoose.isValidObjectId(id)))];
    if (validIds.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid client IDs provided' });
    }

    const scopeQuery = await buildClientAccessQuery({ _id: { $in: validIds } }, req.user);
    const clients = await Client.find(scopeQuery).select('_id name').lean();
    if (clients.length === 0) {
      return res.status(404).json({ success: false, message: 'No matching clients found' });
    }

    const foundIds = clients.map((c) => c._id);

    if (!force) {
      const openDealsMatch = await applyTenantScope({ client: { $in: foundIds }, status: 'open', isDeleted: { $ne: true } }, req.user, 'deal');
      const openDealsAgg = await Deal.aggregate([
        { $match: openDealsMatch },
        { $group: { _id: '$client', count: { $sum: 1 } } },
      ]);

      if (openDealsAgg.length > 0) {
        const countMap = new Map(openDealsAgg.map((row) => [String(row._id), row.count]));
        const blockedClients = clients
          .filter((c) => countMap.has(String(c._id)))
          .map((c) => ({
            _id: c._id,
            name: c.name,
            activeDealsCount: countMap.get(String(c._id)),
          }));

        return res.status(400).json({
          success: false,
          code: 'ACTIVE_DEALS_EXIST',
          blockedClients,
          message: `${blockedClients.length} selected client(s) have active open deals (${blockedClients.map((b) => `${b.name}: ${b.activeDealsCount}`).join(', ')}).`,
        });
      }
    }

    const result = await Client.deleteMany(await buildClientAccessQuery({ _id: { $in: foundIds } }, req.user));
    await cleanupClientReferences(foundIds);

    res.json({
      success: true,
      deletedCount: result.deletedCount || foundIds.length,
      message: `${result.deletedCount || foundIds.length} client(s) deleted successfully.`,
    });
  } catch (e) {
    sendError(res, e);
  }
};

exports.addContact = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid client ID' });
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const data = await populateClientDetail(
      Client.findOneAndUpdate(query, { $push: { contacts: req.body || {} }, updatedAt: new Date() }, { new: true })
    );
    if (!data) return res.status(404).json({ success: false, message: 'Client not found' });
    res.json({ success: true, data });
  } catch (e) {
    sendError(res, e);
  }
};

exports.addNote = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid client ID' });
    const content = String(req.body?.content || '').trim();
    if (!content) return res.status(400).json({ success: false, message: 'Note content is required' });
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const data = await populateClientDetail(
      Client.findOneAndUpdate(query, { $push: { notes: { content, addedBy: req.user._id, addedAt: new Date() } }, updatedAt: new Date() }, { new: true })
    );
    if (!data) return res.status(404).json({ success: false, message: 'Client not found' });
    res.json({ success: true, data });
  } catch (e) {
    sendError(res, e);
  }
};

exports.uploadClientDocument = async (req, res) => {
  const companyId = await getTenantCompanyId(req.user);
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      if (req.file?.publicUrl) removeTenantUploadByUrl(req.file.publicUrl, companyId);
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    if (!req.file && !req.body?.url) {
      return res.status(400).json({ success: false, message: 'Please attach a document file' });
    }
    const docEntry = {
      name: String(req.body?.name || req.file?.originalname || 'Document').trim(),
      url: req.file ? req.file.publicUrl : String(req.body.url).trim(),
      type: String(req.file?.mimetype || req.body?.type || 'document').trim(),
      size: req.file?.size || 0,
      category: String(req.body?.category || 'general').trim(),
      uploadedAt: new Date(),
      uploadedBy: req.user._id,
    };
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const client = await Client.findOneAndUpdate(
      query,
      { $push: { documents: docEntry }, updatedAt: new Date() },
      { new: true }
    ).populate('documents.uploadedBy', 'name email');
    if (!client) {
      if (req.file?.publicUrl) removeTenantUploadByUrl(req.file.publicUrl, companyId);
      return res.status(404).json({ success: false, message: 'Client not found' });
    }
    res.status(201).json({ success: true, data: client.documents, message: 'Document uploaded successfully' });
  } catch (e) {
    if (req.file?.publicUrl) removeTenantUploadByUrl(req.file.publicUrl, companyId);
    sendError(res, e);
  }
};

exports.deleteClientDocument = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.docId)) {
      return res.status(400).json({ success: false, message: 'Invalid client or document ID' });
    }
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });
    const doc = client.documents.id(req.params.docId);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    const docUrl = doc.url;
    doc.deleteOne();
    client.updatedAt = new Date();
    await client.save();
    if (docUrl && client.tenantCompany) {
      removeTenantUploadByUrl(docUrl, client.tenantCompany);
    }
    res.json({ success: true, data: client.documents, message: 'Document deleted' });
  } catch (e) {
    sendError(res, e);
  }
};

exports.addClientAsset = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ success: false, message: 'Asset name is required' });
    const assetEntry = {
      name,
      category: req.body?.category || 'other',
      identifier: String(req.body?.identifier || '').trim(),
      status: req.body?.status || 'active',
      value: Number(req.body?.value) || 0,
      deliveredAt: req.body?.deliveredAt || null,
      renewalDate: req.body?.renewalDate || null,
      notes: String(req.body?.notes || '').trim(),
      addedBy: req.user._id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const client = await Client.findOneAndUpdate(
      query,
      { $push: { assets: assetEntry }, updatedAt: new Date() },
      { new: true, runValidators: true }
    ).populate('assets.addedBy', 'name email');
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });
    res.status(201).json({ success: true, data: client.assets, message: 'Client asset added' });
  } catch (e) {
    sendError(res, e);
  }
};

exports.updateClientAsset = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.assetId)) {
      return res.status(400).json({ success: false, message: 'Invalid client or asset ID' });
    }
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });
    const asset = client.assets.id(req.params.assetId);
    if (!asset) return res.status(404).json({ success: false, message: 'Asset not found' });

    ['name', 'category', 'identifier', 'status', 'value', 'deliveredAt', 'renewalDate', 'notes'].forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        asset[field] = field === 'value' ? (Number(req.body[field]) || 0) : req.body[field];
      }
    });
    asset.updatedAt = new Date();
    client.updatedAt = new Date();
    await client.save();
    res.json({ success: true, data: client.assets, message: 'Asset updated' });
  } catch (e) {
    sendError(res, e);
  }
};

exports.deleteClientAsset = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.assetId)) {
      return res.status(400).json({ success: false, message: 'Invalid client or asset ID' });
    }
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });
    const asset = client.assets.id(req.params.assetId);
    if (!asset) return res.status(404).json({ success: false, message: 'Asset not found' });
    asset.deleteOne();
    client.updatedAt = new Date();
    await client.save();
    res.json({ success: true, data: client.assets, message: 'Asset deleted' });
  } catch (e) {
    sendError(res, e);
  }
};

exports.recordClientPayment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const query = await buildClientAccessQuery({ _id: req.params.id }, req.user);
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });

    const { invoiceId, amount, method = 'bank_transfer', reference = '', notes = '', paidAt } = req.body || {};
    const paymentAmount = Number(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    }

    const companyId = client.tenantCompany || (await getTenantCompanyId(req.user)) || null;
    let linkedInvoice = null;
    if (invoiceId) {
      if (!mongoose.isValidObjectId(invoiceId)) {
        return res.status(400).json({ success: false, message: 'Invalid invoice ID' });
      }
      linkedInvoice = await Invoice.findOne({ _id: invoiceId, client: client._id });
      if (!linkedInvoice) {
        return res.status(404).json({ success: false, message: 'Invoice not found for this client' });
      }
      const balance = Math.max(0, (Number(linkedInvoice.total) || 0) - (Number(linkedInvoice.amountPaid) || 0));
      if (paymentAmount > balance) {
        return res.status(400).json({ success: false, message: `Payment exceeds balance due (${balance})` });
      }
    }

    const payment = await Payment.create({
      company: linkedInvoice?.company || companyId,
      invoice: linkedInvoice?._id || null,
      relatedDeal: linkedInvoice?.relatedDeal || null,
      client: client._id,
      amount: paymentAmount,
      paidAt: paidAt ? new Date(paidAt) : new Date(),
      method,
      reference: String(reference || '').trim(),
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });

    if (linkedInvoice) {
      linkedInvoice.amountPaid = (Number(linkedInvoice.amountPaid) || 0) + paymentAmount;
      linkedInvoice.balanceDue = Math.max(0, (Number(linkedInvoice.total) || 0) - linkedInvoice.amountPaid);
      linkedInvoice.status = linkedInvoice.balanceDue === 0 ? 'paid' : 'partially-paid';
      linkedInvoice.paymentDate = payment.paidAt;
      await linkedInvoice.save();
    }

    await syncClientRevenue(client._id);
    const financials = await computeClientFinancials(client._id);
    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: { payment, financials },
    });
  } catch (e) {
    sendError(res, e);
  }
};
