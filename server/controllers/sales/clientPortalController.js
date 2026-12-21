const crypto = require('crypto');
const mongoose = require('mongoose');
const Client = require('../../models/Client');
const Company = require('../../models/Company');
const Contact = require('../../models/Contact');
const Quotation = require('../../models/Quotation');
const Contract = require('../../models/Contract');
const Ticket = require('../../models/Ticket');
const User = require('../../models/User');
const { computeClientFinancials } = require('../../utils/clientFinancials');
const { applyTenantScope } = require('../../utils/tenantHelper');

const isTokenValid = (client) => {
  if (!client || !client.portalEnabled || !client.portalToken) return false;
  if (client.portalExpiresAt && new Date(client.portalExpiresAt) < new Date()) return false;
  return true;
};

exports.generatePortalLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'client');
    const client = await Client.findOne(query);
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    const regenerate = Boolean(req.body?.regenerate);
    const expiresInDays = Math.min(365, Math.max(1, Number(req.body?.expiresInDays) || 90));
    if (!client.portalToken || regenerate) {
      client.portalToken = crypto.randomBytes(24).toString('hex');
    }
    client.portalEnabled = true;
    client.portalExpiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
    client.updatedAt = new Date();
    await client.save();

    res.json({
      success: true,
      data: {
        portalToken: client.portalToken,
        portalEnabled: client.portalEnabled,
        portalExpiresAt: client.portalExpiresAt,
        portalPath: `/portal/${client.portalToken}`,
      },
      message: 'Client self-service portal link ready',
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.revokePortalLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'client');
    const client = await Client.findOne(query);
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    client.portalEnabled = false;
    client.portalToken = null;
    client.portalExpiresAt = null;
    client.updatedAt = new Date();
    await client.save();

    res.json({ success: true, message: 'Client portal access revoked' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.getPortalByToken = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token || token.length < 16) {
      return res.status(400).json({ success: false, message: 'Invalid portal token' });
    }

    const client = await Client.findOne({ portalToken: token, portalEnabled: true }).lean();
    if (!isTokenValid(client)) {
      return res.status(404).json({ success: false, message: 'This client portal link is invalid or has expired.' });
    }

    const [company, financials, quotations, contracts, contacts] = await Promise.all([
      client.tenantCompany
        ? Company.findById(client.tenantCompany)
          .select('name email phone website gstin upiId upiName bankDetails branding address')
          .lean()
        : null,
      computeClientFinancials(client._id),
      Quotation.find({ client: client._id, isDeleted: { $ne: true } })
        .select('quotationNumber quotationName status quotationDate priceValidUntil grandTotal total currency publicToken')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Contract.find({ client: client._id, isDeleted: { $ne: true } })
        .select('contractNumber title type status value currency startDate endDate publicToken clientSignature.signedAt clientSignature.signedByName')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Contact.find({ client: client._id }).select('_id').lean(),
    ]);

    const contactIds = contacts.map((c) => c._id);
    const ticketOr = [{ client: client._id }];
    if (contactIds.length > 0) ticketOr.push({ contact: { $in: contactIds } });

    const tickets = await Ticket.find({ $or: ticketOr })
      .select('ticketNumber subject description priority status category csat createdAt updatedAt closedAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const safeAssets = (Array.isArray(client.assets) ? client.assets : []).map((a) => ({
      _id: a._id,
      name: a.name,
      category: a.category,
      identifier: a.identifier,
      status: a.status,
      value: a.value,
      deliveredAt: a.deliveredAt,
      renewalDate: a.renewalDate,
    }));

    const safeDocs = (Array.isArray(client.documents) ? client.documents : []).map((d) => ({
      _id: d._id,
      name: d.name,
      category: d.category,
      size: d.size,
      url: d.url,
      uploadedAt: d.uploadedAt,
    }));

    res.json({
      success: true,
      data: {
        client: {
          _id: client._id,
          name: client.name,
          company: client.company,
          email: client.email,
          phone: client.phone,
          gstin: client.gstin,
          status: client.status,
          portalExpiresAt: client.portalExpiresAt,
        },
        company: company || null,
        financials: {
          totalInvoiced: financials.totalInvoiced,
          totalPaid: financials.totalPaid,
          totalPending: financials.totalPending,
          totalOverdue: financials.totalOverdue,
          invoiceCount: financials.invoiceCount,
          paidInvoiceCount: financials.paidInvoiceCount,
          pendingInvoiceCount: financials.pendingInvoiceCount,
        },
        invoices: (financials.invoices || []).map((inv) => ({
          _id: inv._id,
          invoiceNumber: inv.invoiceNumber,
          status: inv.status,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          total: inv.total,
          amountPaid: inv.amountPaid,
          balanceDue: inv.balanceDue,
          currency: inv.currency || 'INR',
        })),
        payments: (financials.payments || []).map((p) => ({
          _id: p._id,
          amount: p.amount,
          method: p.method || p.paymentMethod || 'bank_transfer',
          reference: p.reference || p.transactionId || '',
          status: p.status || 'completed',
          paidAt: p.paidAt || p.paymentDate || p.createdAt,
        })),
        assets: safeAssets,
        documents: safeDocs,
        quotations,
        contracts,
        tickets,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPortalTicket = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const client = await Client.findOne({ portalToken: token, portalEnabled: true });
    if (!isTokenValid(client)) {
      return res.status(404).json({ success: false, message: 'Portal link is invalid or expired.' });
    }

    const subject = String(req.body?.subject || '').trim();
    const description = String(req.body?.description || '').trim();
    const priority = ['low', 'medium', 'high', 'urgent'].includes(req.body?.priority) ? req.body.priority : 'medium';
    const category = String(req.body?.category || 'general').trim();
    if (!subject || !description) {
      return res.status(400).json({ success: false, message: 'Subject and description are required.' });
    }

    let contact = await Contact.findOne({ client: client._id });
    if (!contact) {
      const parts = String(client.name || 'Client').trim().split(/\s+/);
      contact = await Contact.create({
        firstName: parts[0] || 'Client',
        lastName: parts.slice(1).join(' ') || 'Portal',
        email: client.email || `${client._id}@portal.local`,
        phone: client.phone || '',
        client: client._id,
        tenantCompany: client.tenantCompany || null,
      });
    }

    let creatorId = client.createdBy;
    if (!creatorId) {
      const fallbackUser = await User.findOne(
        client.tenantCompany ? { company: client.tenantCompany } : {}
      ).select('_id').lean();
      creatorId = fallbackUser?._id || client._id;
    }

    const ticket = await Ticket.create({
      contact: contact._id,
      client: client._id,
      subject,
      description,
      priority,
      category,
      type: 'support',
      status: 'open',
      createdBy: creatorId,
      messages: [
        {
          body: description,
          content: description,
          messageType: 'customer',
          isInternal: false,
          sentAt: new Date(),
        },
      ],
    });

    res.status(201).json({
      success: true,
      data: ticket,
      message: `Support ticket ${ticket.ticketNumber} created successfully.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.submitTicketCsat = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const client = await Client.findOne({ portalToken: token, portalEnabled: true }).lean();
    if (!isTokenValid(client)) {
      return res.status(404).json({ success: false, message: 'Portal link is invalid or expired.' });
    }

    const { ticketId, rating, feedback = '' } = req.body || {};
    const ratingNum = Number(rating);
    if (!mongoose.isValidObjectId(ticketId) || !Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ success: false, message: 'Provide a valid ticket and rating (1-5).' });
    }

    const contacts = await Contact.find({ client: client._id }).select('_id').lean();
    const ticket = await Ticket.findOne({
      _id: ticketId,
      $or: [
        { client: client._id },
        ...(contacts.length ? [{ contact: { $in: contacts.map((c) => c._id) } }] : []),
      ],
    });
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    ticket.csat = { rating: ratingNum, feedback: String(feedback || '').trim().slice(0, 500), submittedAt: new Date() };
    await ticket.save();

    res.json({ success: true, data: ticket.csat, message: 'Thank you for rating our support!' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
