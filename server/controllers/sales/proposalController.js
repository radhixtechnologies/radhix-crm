const mongoose = require('mongoose');
const Proposal = require('../../models/Proposal');
const Invoice = require('../../models/Invoice');
const Deal = require('../../models/Deal');
const logActivity = require('../../utils/activityLogger');
const { generateInvoicePDF } = require('../../utils/pdfGenerator');
const { sendInvoiceEmail, sendProposalEmail } = require('../../utils/emailService');
const {
  applyTenantScope,
  getTenantCompanyId,
  isTeamManagerOrAdmin,
  intersectQuery,
  resolveOwnAssigneeIds,
} = require('../../utils/tenantHelper');

const buildProposalAccessQuery = async (baseQuery, user) => {
  let query = { ...(baseQuery || {}) };
  if (!isTeamManagerOrAdmin(user)) {
    const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
    const dealOwnerCond = ownUserId
      ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
      : { assignedTo: { $in: assigneeIds } };
    const ownDealIds = await Deal.find(
      await applyTenantScope({ isDeleted: { $ne: true }, ...dealOwnerCond }, user, 'deal')
    ).distinct('_id');
    const conds = [
      ...(ownUserId ? [{ proposalOwner: ownUserId }, { createdBy: ownUserId }] : []),
      ...(ownDealIds.length > 0 ? [{ deal: { $in: ownDealIds } }] : []),
    ];
    query = intersectQuery(query, conds.length > 0 ? { $or: conds } : { _id: null });
  }
  return applyTenantScope(query, user, 'proposal');
};

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nextPrefixedNumber = async (Model, field, prefix, scopeFilter) => {
  const count = await Model.countDocuments(scopeFilter);
  const latest = await Model.findOne(scopeFilter).sort({ createdAt: -1 }).select(field).lean();
  const match = String(latest?.[field] || '').match(/(\d+)$/);
  const nextSeq = Math.max(count + 1, match ? parseInt(match[1], 10) + 1 : 1);
  return `${prefix}-${String(nextSeq).padStart(6, '0')}`;
};

// Helper function to generate proposal PDF (similar to invoice)
const generateProposalPDF = async (proposal, client) => {
  const PDFDocument = require('pdfkit');
  const fs = require('fs');
  const path = require('path');

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const fileName = `proposal_${proposal.proposalNumber || 'draft'}_${Date.now()}.pdf`;
      const uploadsDir = path.join(__dirname, '../../../uploads/proposals');

      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const filePath = path.join(uploadsDir, fileName);
      const stream = fs.createWriteStream(filePath);
      doc.pipe(stream);

      // Safe date formatting helper
      const formatDate = (date) => {
        if (!date) return 'N/A';
        try {
          return new Date(date).toLocaleDateString();
        } catch (e) {
          return 'Invalid Date';
        }
      };

      // Header
      doc.image(path.join(__dirname, '../../utils/radhix-technologies-logo.png'), 50, 30, { fit: [100, 58] });
      doc.fontSize(24).font('Helvetica-Bold').text('PROPOSAL', { align: 'right' }).moveDown();
      doc.fontSize(12).font('Helvetica')
        .text(`Proposal #: ${proposal.proposalNumber || 'N/A'}`, { align: 'right' })
        .text(`Issue Date: ${formatDate(proposal.issueDate)}`, { align: 'right' })
        .text(`Expiry Date: ${formatDate(proposal.expiryDate)}`, { align: 'right' })
        .moveDown(2);

      // Company info
      doc.fontSize(14).font('Helvetica-Bold').text('From:', 50, 120)
        .fontSize(10).font('Helvetica')
        .text('Radhix Technologies', 50, 145)
        .text('123 Business Street', 50, 160)
        .text('City, State 12345', 50, 175);

      // Client info (handle null client)
      const clientName = client?.name || 'N/A';
      const clientCompany = client?.company || '';

      doc.fontSize(14).font('Helvetica-Bold').text('To:', 350, 120)
        .fontSize(10).font('Helvetica')
        .text(clientName, 350, 145)
        .text(clientCompany, 350, 160);

      // Items table
      let yPos = 300;
      doc.fontSize(10).font('Helvetica-Bold')
        .text('Description', 50, yPos)
        .text('Qty', 350, yPos)
        .text('Rate', 400, yPos)
        .text('Amount', 500, yPos);

      yPos += 20;
      doc.moveTo(50, yPos).lineTo(550, yPos).stroke();
      yPos += 10;

      const items = Array.isArray(proposal.items) ? proposal.items : [];

      items.forEach((item) => {
        doc.fontSize(9).font('Helvetica')
          .text(item.description || '', 50, yPos, { width: 280 })
          .text((item.quantity || 0).toString(), 350, yPos)
          .text(`$${(item.rate || 0).toFixed(2)}`, 400, yPos)
          .text(`$${(item.amount || 0).toFixed(2)}`, 500, yPos);
        yPos += 25;
      });

      yPos += 10;
      doc.moveTo(400, yPos).lineTo(550, yPos).stroke();
      yPos += 15;

      const subtotal = proposal.subtotal || 0;
      const tax = proposal.tax || 0;
      const discount = proposal.discount || 0;
      const total = proposal.total || 0;

      doc.font('Helvetica').text('Subtotal:', 400, yPos).text(`$${subtotal.toFixed(2)}`, 500, yPos);

      if (tax > 0) {
        yPos += 20;
        doc.text(`Tax (${proposal.taxRate || 0}%):`, 400, yPos).text(`$${tax.toFixed(2)}`, 500, yPos);
      }

      if (discount > 0) {
        yPos += 20;
        doc.text('Discount:', 400, yPos).text(`-$${discount.toFixed(2)}`, 500, yPos);
      }

      yPos += 20;
      doc.moveTo(400, yPos).lineTo(550, yPos).stroke();
      yPos += 15;
      doc.fontSize(12).font('Helvetica-Bold').text('Total:', 400, yPos).text(`$${total.toFixed(2)}`, 500, yPos);

      doc.end();

      stream.on('finish', () => {
        resolve({ filePath, fileName, url: `/uploads/proposals/${fileName}` });
      });

      stream.on('error', reject);
    } catch (error) {
      reject(error);
    }
  });
};

// @desc    Get all proposals
// @route   GET /api/sales/proposals
// @access  Private
exports.getProposals = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;
    const { status, search, deal, client } = req.query;

    let query = { isDeleted: { $ne: true } };

    if (status) query.status = status;
    if (deal && mongoose.isValidObjectId(deal)) query.deal = deal;
    if (client && mongoose.isValidObjectId(client)) query.client = client;

    if (search) {
      const rx = escapeRegex(String(search).trim());
      query.$or = [
        { proposalNumber: { $regex: rx, $options: 'i' } },
        { title: { $regex: rx, $options: 'i' } },
      ];
    }

    query = await buildProposalAccessQuery(query, req.user);

    const proposals = await Proposal.find(query)
      .populate('client', 'name company email')
      .populate('contactPersons', 'firstName lastName email')
      .populate('deal', 'title value')
      .populate('proposalOwner', 'name email')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Proposal.countDocuments(query);

    res.status(200).json({
      success: true,
      count: proposals.length,
      total,
      page,
      pages: Math.ceil(total / limit),
      data: proposals,
    });
  } catch (error) {
    console.error('Error fetching proposals:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single proposal
// @route   GET /api/sales/proposals/:id
// @access  Private
exports.getProposal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid proposal id' });
    }
    const proposal = await Proposal.findOne(
      await buildProposalAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    )
      .populate('client')
      .populate('contactPersons')
      .populate('deal')
      .populate('proposalOwner', 'name email')
      .populate('createdBy', 'name email')
      .populate('lastModifiedBy', 'name email')
      .populate('approvedBy', 'name email')
      .populate('convertedToQuotation');

    if (!proposal) {
      return res.status(404).json({
        success: false,
        message: 'Proposal not found',
      });
    }

    res.status(200).json({
      success: true,
      data: proposal,
    });
  } catch (error) {
    console.error('Error fetching proposal:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Create proposal
// @route   POST /api/sales/proposals
// @access  Private
exports.createProposal = async (req, res) => {
  try {
    const {
      // Identification & Links
      title, proposalType, client, contactPersons, deal,
      // Dates & Validity
      proposalDate, validUntil, submissionDate,
      // Status & Workflow
      internalApprovalRequired,
      // Business Content
      clientRequirements, scopeOfWork, solutionOverview, deliverables,
      exclusions, assumptions, dependencies,
      // Commercial & Legal
      paymentTerms, executionTimeline, warrantyTerms, supportTerms,
      slaReference, confidentialityClause, terminationClause, governingLaw,
      // Metadata
      estimatedValue, currency, language, industry, tags, notes,
      // Old fields for backward compatibility
      issueDate, expiryDate, items, taxRate, tax, discount, terms
    } = req.body || {};

    if (!client) {
      return res.status(400).json({
        success: false,
        message: 'Client is required',
      });
    }

    const companyId = await getTenantCompanyId(req.user);

    // Validate Deal Stage if deal is provided
    let contactId = req.body?.contact || null;
    let contactPersonsArray = contactPersons || [];

    if (deal) {
      if (!mongoose.isValidObjectId(deal)) {
        return res.status(400).json({ success: false, message: 'Invalid deal id' });
      }
      const dealObj = await Deal.findOne(
        await applyTenantScope({ _id: deal, isDeleted: { $ne: true } }, req.user, 'deal')
      ).populate('contact');
      if (!dealObj) {
        return res.status(404).json({ success: false, message: 'Deal not found' });
      }

      const allowedStages = ['new-deal', 'contacted', 'qualified', 'proposal', 'proposal-sent', 'quotation', 'negotiation'];
      if (!allowedStages.includes(dealObj.stage)) {
        return res.status(400).json({
          success: false,
          message: `Proposals can only be created in active pipeline stages. Current stage: ${dealObj.stage}`
        });
      }

      if (dealObj.contact && !contactId && contactPersonsArray.length === 0) {
        contactId = dealObj.contact._id || dealObj.contact;
        contactPersonsArray = [contactId];
      }
    }

    // Calculate totals if items are provided (backward compatibility)
    let subtotal = 0;
    let taxAmount = 0;
    let total = estimatedValue || 0;
    let itemsWithAmounts = [];

    if (items && items.length > 0) {
      subtotal = items.reduce((sum, item) => {
        const amount = (item.quantity || 0) * (item.rate || 0);
        return sum + amount;
      }, 0);

      taxAmount = tax || (subtotal * (taxRate || 0) / 100);
      total = subtotal + taxAmount - (discount || 0);

      itemsWithAmounts = items.map((item) => ({
        ...item,
        amount: (item.quantity || 0) * (item.rate || 0),
      }));
    }

    const proposalNumber = await nextPrefixedNumber(
      Proposal,
      'proposalNumber',
      'PROP',
      companyId ? { tenantCompany: companyId } : { tenantCompany: null }
    );

    const proposal = await Proposal.create({
      tenantCompany: companyId || null,
      // Auto-generated
      proposalNumber,

      // Identification & Links
      title: title || proposalNumber,
      proposalType: proposalType || 'standard',
      client,
      contactPersons: contactPersonsArray,
      deal: deal || null,
      proposalOwner: req.user._id,

      // Dates & Validity
      proposalDate: proposalDate || issueDate || new Date(),
      validUntil: validUntil || expiryDate,
      submissionDate: submissionDate || null,

      // Status & Workflow
      status: 'draft',
      internalApprovalRequired: internalApprovalRequired || false,
      approvalStatus: internalApprovalRequired ? 'pending' : 'not-required',

      // Business Content
      clientRequirements: clientRequirements || '',
      scopeOfWork: scopeOfWork || '',
      solutionOverview: solutionOverview || '',
      deliverables: deliverables || [],
      exclusions: exclusions || '',
      assumptions: assumptions || '',
      dependencies: dependencies || '',

      // Commercial & Legal
      paymentTerms: paymentTerms || terms || '',
      executionTimeline: executionTimeline || '',
      warrantyTerms: warrantyTerms || '',
      supportTerms: supportTerms || '',
      slaReference: slaReference || '',
      confidentialityClause: confidentialityClause || '',
      terminationClause: terminationClause || '',
      governingLaw: governingLaw || '',

      // Pricing
      estimatedValue: estimatedValue || total || 0,
      currency: currency || 'INR',

      // Metadata
      language: language || 'English',
      industry: industry || '',
      tags: tags || [],
      notes: notes || '',

      // Backward compatibility - old fields
      ...(items && items.length > 0 && {
        items: itemsWithAmounts,
        subtotal,
        tax: taxAmount,
        taxRate: taxRate || 0,
        discount: discount || 0,
        total,
      }),

      // System fields
      createdBy: req.user._id,
    });

    await logActivity(req.user._id, 'create', 'sales', 'Proposal', proposal._id, req.body, req.ip);

    res.status(201).json({
      success: true,
      data: proposal,
    });
  } catch (error) {
    console.error('❌ Error creating proposal:', error);
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update proposal
// @route   PUT /api/sales/proposals/:id
// @access  Private
exports.updateProposal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid proposal id' });
    }
    const proposal = await Proposal.findOne(
      await buildProposalAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    );

    if (!proposal) {
      return res.status(404).json({
        success: false,
        message: 'Proposal not found',
      });
    }

    // Check if associated deal is WON
    if (proposal.deal) {
      const dealObj = await Deal.findById(proposal.deal);
      if (dealObj && ['won', 'closed-won'].includes(dealObj.stage)) {
        return res.status(400).json({
          success: false,
          message: 'Cannot edit proposal because the deal is already WON.'
        });
      }
    }

    const safeBody = { ...(req.body || {}) };
    delete safeBody._id;
    delete safeBody.tenantCompany;
    delete safeBody.createdBy;
    delete safeBody.proposalNumber;

    // Calculate totals if items are provided (backward compatibility)
    if (Array.isArray(safeBody.items) && safeBody.items.length > 0) {
      const subtotal = safeBody.items.reduce((sum, item) => {
        const amount = (item.quantity || 0) * (item.rate || 0);
        return sum + amount;
      }, 0);

      safeBody.subtotal = subtotal;
      const taxAmount = safeBody.tax ?? (subtotal * (safeBody.taxRate ?? proposal.taxRate ?? 0) / 100);
      safeBody.tax = taxAmount;
      safeBody.total = subtotal + taxAmount - (safeBody.discount ?? proposal.discount ?? 0);

      safeBody.items = safeBody.items.map((item) => ({
        ...item,
        amount: (item.quantity || 0) * (item.rate || 0),
      }));
    }

    safeBody.lastModifiedBy = req.user._id;

    Object.assign(proposal, safeBody);
    await proposal.save();

    await logActivity(req.user._id, 'update', 'sales', 'Proposal', proposal._id, safeBody, req.ip);

    res.status(200).json({
      success: true,
      data: proposal,
    });
  } catch (error) {
    console.error('Error updating proposal:', error);
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Generate proposal PDF
// @route   POST /api/sales/proposals/:id/generate-pdf
// @access  Private
exports.downloadProposal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid proposal id' });
    }
    const proposal = await Proposal.findOne(
      await buildProposalAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    ).populate('client').populate('createdBy');

    if (!proposal) {
      return res.status(404).json({
        success: false,
        message: 'Proposal not found',
      });
    }

    const result = await generateProposalPDF(proposal, proposal.client);

    proposal.pdfUrl = result.url;
    await proposal.save();

    res.status(200).json({
      success: true,
      data: {
        pdfUrl: result.url,
        fileName: result.fileName,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Email proposal
// @route   POST /api/sales/proposals/:id/email
// @access  Private
exports.emailProposal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid proposal id' });
    }
    const proposal = await Proposal.findOne(
      await buildProposalAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    )
      .populate('client')
      .populate('contactPersons')
      .populate('deal')
      .populate('createdBy');

    if (!proposal) {
      return res.status(404).json({
        success: false,
        message: 'Proposal not found',
      });
    }

    // CRITICAL: Validate contact exists with email
    // Filter out nulls (in case of deleted contacts)
    const validContactPersons = (proposal.contactPersons || []).filter(person => person !== null);

    if (validContactPersons.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select a primary contact person for this proposal before sending.',
      });
    }

    const recipient = validContactPersons[0];

    if (!recipient.email) {
      return res.status(400).json({
        success: false,
        message: 'Primary contact person does not have an email address. Please update the contact information.',
      });
    }

    let pdfPath = null;
    if (proposal.pdfUrl) {
      pdfPath = proposal.pdfUrl.replace('/uploads', require('path').join(__dirname, '../../../uploads'));
    } else {
      const pdfResult = await generateProposalPDF(proposal, proposal.client);
      proposal.pdfUrl = pdfResult.url;
      pdfPath = pdfResult.filePath;
    }

    // Send email to CONTACT using dedicated proposal email function
    try {
      await sendProposalEmail(proposal, recipient, pdfPath);
    } catch (emailError) {
      return res.status(502).json({
        success: false,
        message: `Failed to send email via SMTP provider. Error: ${emailError.message}`,
      });
    }

    proposal.emailSent = true;
    proposal.emailSentAt = new Date();
    proposal.status = proposal.status === 'draft' ? 'sent' : proposal.status;
    await proposal.save();

    const tenantCompanyId = proposal.tenantCompany || (await getTenantCompanyId(req.user)) || null;

    if (proposal.deal) {
      const dealId = proposal.deal._id || proposal.deal;
      const dealObj = await Deal.findById(dealId);

      if (dealObj) {
        const stageOrder = ['new-deal', 'proposal', 'quotation', 'negotiation', 'closed-won', 'closed-lost'];
        const currentStageIndex = stageOrder.indexOf(dealObj.stage);
        const targetStage = 'proposal';
        const targetStageIndex = stageOrder.indexOf(targetStage);

        const canUpdate =
          dealObj.stage !== 'closed-won' &&
          dealObj.stage !== 'closed-lost' &&
          currentStageIndex < targetStageIndex;

        if (canUpdate) {
          const oldStage = dealObj.stage;
          const oldProbability = dealObj.probability;

          dealObj.stage = targetStage;
          dealObj.probability = 40;

          await dealObj.save();

          await logActivity(
            req.user._id,
            'update',
            'sales',
            'Deal',
            dealObj._id,
            {
              stage: { from: oldStage, to: targetStage },
              probability: { from: oldProbability, to: 40 },
              reason: 'Proposal sent'
            },
            req.ip
          );
        }
      }
    }

    // Create Activity Log for Proposal Sent
    const Activity = require('../../models/Activity');
    const contactName = recipient ? `${recipient.firstName} ${recipient.lastName}` : 'Contact';
    const contactEmail = recipient ? recipient.email : '';

    try {
      await Activity.create({
        company: tenantCompanyId,
        type: 'email',
        subject: `Proposal ${proposal.proposalNumber} sent`,
        description: `Proposal sent to ${contactName} (${contactEmail})`,
        relatedTo: {
          entityType: 'Deal',
          entityId: proposal.deal ? (proposal.deal._id || proposal.deal) : null,
          entityName: proposal.title
        },
        createdBy: req.user._id,
        status: 'completed',
        date: new Date()
      });
    } catch (activityError) {
      console.error('Failed to create activity log:', activityError);
    }

    if (proposal.deal) {
      try {
        const FollowUp = require('../../models/FollowUp');
        const followUpDate = new Date();
        followUpDate.setDate(followUpDate.getDate() + 3);

        const dealId = proposal.deal._id || proposal.deal;
        const dealForFollowUp = await Deal.findById(dealId).populate('assignedTo');

        await FollowUp.create({
          company: tenantCompanyId,
          type: 'deal',
          relatedId: dealId,
          title: `Follow up on proposal ${proposal.proposalNumber}`,
          description: `Check client's response to proposal "${proposal.title}"`,
          scheduledDate: followUpDate,
          scheduledTime: '10:00',
          typeOfFollowUp: 'call',
          status: 'pending',
          assignedTo: dealForFollowUp?.assignedTo?._id || req.user._id,
          createdBy: req.user._id
        });
      } catch (error) {
        console.error('⚠️ Error scheduling follow-up:', error.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Proposal email sent successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to send email',
    });
  }
};

// @desc    Convert proposal to invoice
// @route   POST /api/sales/proposals/:id/convert-to-invoice
// @access  Private
exports.convertToInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid proposal id' });
    }
    const proposal = await Proposal.findOne(
      await buildProposalAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    ).populate('client');

    if (!proposal) {
      return res.status(404).json({
        success: false,
        message: 'Proposal not found',
      });
    }

    if (!proposal.client?._id) {
      return res.status(400).json({
        success: false,
        message: 'Proposal must have a linked client before converting to invoice',
      });
    }

    const tenantCompanyId = proposal.tenantCompany || (await getTenantCompanyId(req.user)) || null;
    const invoiceNumber = await nextPrefixedNumber(
      Invoice,
      'invoiceNumber',
      'INV',
      tenantCompanyId ? { company: tenantCompanyId } : { company: null }
    );

    const invoice = await Invoice.create({
      company: tenantCompanyId,
      invoiceNumber,
      client: proposal.client._id,
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      items: proposal.items || [],
      subtotal: proposal.subtotal || proposal.estimatedValue || 0,
      tax: proposal.tax || 0,
      taxRate: proposal.taxRate || 0,
      discount: proposal.discount || 0,
      total: proposal.total || proposal.estimatedValue || 0,
      balanceDue: proposal.total || proposal.estimatedValue || 0,
      notes: `Converted from proposal ${proposal.proposalNumber}`,
      status: 'draft',
      createdBy: req.user._id,
    });

    proposal.convertedToInvoice = invoice._id;
    proposal.status = 'accepted';
    proposal.acceptedDate = new Date();
    await proposal.save();

    res.status(200).json({
      success: true,
      data: invoice,
      message: 'Proposal converted to invoice successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete proposal
// @route   DELETE /api/sales/proposals/:id
// @access  Private
exports.deleteProposal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid proposal id' });
    }
    const proposal = await Proposal.findOneAndDelete(
      await buildProposalAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user)
    );
    if (!proposal) {
      return res.status(404).json({
        success: false,
        message: 'Proposal not found',
      });
    }
    res.status(200).json({
      success: true,
      message: 'Proposal deleted successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


















