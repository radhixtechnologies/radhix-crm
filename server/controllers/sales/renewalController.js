const mongoose = require('mongoose');
const Client = require('../../models/Client');
const Invoice = require('../../models/Invoice');
const Company = require('../../models/Company');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');
const { sendEmail } = require('../../utils/emailService');
const logActivity = require('../../utils/activityLogger');

const DAY_MS = 24 * 60 * 60 * 1000;

const classifyBucket = (renewalDate, now) => {
  if (!renewalDate) return 'no_date';
  const diffDays = Math.ceil((new Date(renewalDate).getTime() - now.getTime()) / DAY_MS);
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 7) return 'due7';
  if (diffDays <= 15) return 'due15';
  if (diffDays <= 30) return 'due30';
  return 'upcoming';
};

exports.getRenewals = async (req, res) => {
  try {
    const { search = '', category = '', bucket = '' } = req.query;
    const baseQuery = await applyTenantScope(
      { 'assets.0': { $exists: true } },
      req.user,
      'client'
    );
    const clients = await Client.find(baseQuery)
      .select('name company email phone status assets assignedTo tenantCompany')
      .populate({
        path: 'assignedTo',
        select: 'user employeeId',
        populate: { path: 'user', select: 'name email' },
      })
      .lean();

    const now = new Date();
    const term = String(search || '').trim().toLowerCase();
    const allItems = [];
    const summary = {
      totalAssets: 0,
      overdueCount: 0,
      due7Count: 0,
      due15Count: 0,
      due30Count: 0,
      upcomingCount: 0,
      renewalPipelineValue: 0,
      overdueValue: 0,
    };

    for (const client of clients) {
      for (const asset of client.assets || []) {
        if (asset.status === 'retired') continue;
        const itemBucket = classifyBucket(asset.renewalDate, now);
        const daysRemaining = asset.renewalDate
          ? Math.ceil((new Date(asset.renewalDate).getTime() - now.getTime()) / DAY_MS)
          : null;
        const value = Number(asset.value) || 0;

        summary.totalAssets += 1;
        if (itemBucket === 'overdue') {
          summary.overdueCount += 1;
          summary.overdueValue += value;
          summary.renewalPipelineValue += value;
        } else if (itemBucket === 'due7') {
          summary.due7Count += 1;
          summary.renewalPipelineValue += value;
        } else if (itemBucket === 'due15') {
          summary.due15Count += 1;
          summary.renewalPipelineValue += value;
        } else if (itemBucket === 'due30') {
          summary.due30Count += 1;
          summary.renewalPipelineValue += value;
        } else if (itemBucket === 'upcoming') {
          summary.upcomingCount += 1;
        }

        if (category && asset.category !== category) continue;
        if (bucket && itemBucket !== bucket) continue;
        if (term) {
          const hay = `${client.name} ${client.company} ${client.phone} ${client.email} ${asset.name} ${asset.identifier} ${asset.category}`.toLowerCase();
          if (!hay.includes(term)) continue;
        }

        allItems.push({
          clientId: client._id,
          clientName: client.name,
          clientCompany: client.company,
          clientEmail: client.email,
          clientPhone: client.phone,
          ownerName: client.assignedTo?.user?.name || client.assignedTo?.employeeId || 'Unassigned',
          assetId: asset._id,
          name: asset.name,
          category: asset.category,
          identifier: asset.identifier || '',
          status: asset.status,
          value,
          deliveredAt: asset.deliveredAt,
          renewalDate: asset.renewalDate,
          daysRemaining,
          bucket: itemBucket,
          notes: asset.notes || '',
          lastReminderSentAt: asset.lastReminderSentAt || null,
        });
      }
    }

    const order = { overdue: 0, due7: 1, due15: 2, due30: 3, upcoming: 4, no_date: 5 };
    allItems.sort((a, b) => {
      if (order[a.bucket] !== order[b.bucket]) return order[a.bucket] - order[b.bucket];
      return (a.daysRemaining ?? 99999) - (b.daysRemaining ?? 99999);
    });

    res.json({ success: true, data: allItems, total: allItems.length, summary });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.createRenewalInvoice = async (req, res) => {
  try {
    const { clientId, assetId } = req.params;
    if (!mongoose.isValidObjectId(clientId) || !mongoose.isValidObjectId(assetId)) {
      return res.status(400).json({ success: false, message: 'Invalid client or asset ID' });
    }
    const query = await applyTenantScope({ _id: clientId }, req.user, 'client');
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });

    const asset = client.assets.id(assetId);
    if (!asset) return res.status(404).json({ success: false, message: 'Asset not found' });

    const companyId = client.tenantCompany || (await getTenantCompanyId(req.user)) || null;
    const company = companyId ? await Company.findById(companyId).lean() : null;
    const rate = Number(req.body?.amount ?? asset.value ?? 0) || 0;
    const taxRate = req.body?.taxRate !== undefined ? Number(req.body.taxRate) : 18;
    const taxAmount = Math.round(((rate * taxRate) / 100) * 100) / 100;
    const total = Math.round((rate + taxAmount) * 100) / 100;
    const isInterState = Boolean(
      company?.stateCode && client.stateCode && String(company.stateCode) !== String(client.stateCode)
    );

    const invCount = await Invoice.countDocuments(companyId ? { company: companyId } : {});
    const invoiceNumber = `REN-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`;
    const dueDate = asset.renewalDate && new Date(asset.renewalDate) > new Date()
      ? new Date(asset.renewalDate)
      : new Date(Date.now() + 7 * DAY_MS);

    const invoice = await Invoice.create({
      company: companyId,
      invoiceNumber,
      client: client._id,
      issueDate: new Date(),
      dueDate,
      items: [
        {
          name: `Renewal: ${asset.name} (${String(asset.category || 'asset').toUpperCase()})`,
          description: asset.identifier ? `Identifier: ${asset.identifier}` : 'Annual AMC / Renewal Charge',
          hsnSac: '998314',
          quantity: 1,
          unit: 'YR',
          rate,
          taxRate,
          amount: rate,
        },
      ],
      billedTo: {
        name: client.company || client.name,
        address: [client.address?.street, client.address?.city, client.address?.state, client.address?.zipCode].filter(Boolean).join(', '),
        state: client.address?.state || '',
        stateCode: client.stateCode || '',
        gstin: client.gstin || '',
        pan: client.pan || '',
      },
      gstDetails: {
        cgstRate: isInterState ? 0 : taxRate / 2,
        cgstAmount: isInterState ? 0 : Math.round((taxAmount / 2) * 100) / 100,
        sgstRate: isInterState ? 0 : taxRate / 2,
        sgstAmount: isInterState ? 0 : Math.round((taxAmount / 2) * 100) / 100,
        igstRate: isInterState ? taxRate : 0,
        igstAmount: isInterState ? taxAmount : 0,
      },
      subtotal: rate,
      tax: taxAmount,
      taxRate,
      total,
      amountPaid: 0,
      balanceDue: total,
      status: 'sent',
      notes: `Auto-generated renewal invoice for asset "${asset.name}".`,
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      data: invoice,
      message: `Renewal invoice ${invoice.invoiceNumber} created!`,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.sendRenewalReminder = async (req, res) => {
  try {
    const { clientId, assetId } = req.params;
    if (!mongoose.isValidObjectId(clientId) || !mongoose.isValidObjectId(assetId)) {
      return res.status(400).json({ success: false, message: 'Invalid client or asset ID' });
    }
    const query = await applyTenantScope({ _id: clientId }, req.user, 'client');
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });

    const asset = client.assets.id(assetId);
    if (!asset) return res.status(404).json({ success: false, message: 'Asset not found' });

    const dueLabel = asset.renewalDate
      ? new Date(asset.renewalDate).toLocaleDateString('en-IN')
      : 'Upcoming';
    const messageText = `Hello ${client.name}, your ${asset.category} "${asset.name}"${asset.identifier ? ` (${asset.identifier})` : ''} is due for renewal on ${dueLabel}. Amount: INR ${(Number(asset.value) || 0).toLocaleString('en-IN')}. Please confirm renewal to avoid service interruption.`;

    let emailSent = false;
    if (client.email) {
      try {
        await sendEmail({
          to: client.email,
          subject: `Renewal Reminder: ${asset.name} (${dueLabel})`,
          text: messageText,
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px;border:1px solid #e2e8f0;border-radius:10px;">
            <h2 style="margin-top:0;color:#1e3a8a;">Asset Renewal Reminder</h2>
            <p>Hello <strong>${client.name}</strong>,</p>
            <p>This is a friendly reminder that your following asset/service is coming up for renewal:</p>
            <ul>
              <li><strong>Asset:</strong> ${asset.name} (${String(asset.category || '').toUpperCase()})</li>
              ${asset.identifier ? `<li><strong>Reference:</strong> ${asset.identifier}</li>` : ''}
              <li><strong>Renewal Date:</strong> ${dueLabel}</li>
              <li><strong>Renewal Value:</strong> ₹${(Number(asset.value) || 0).toLocaleString('en-IN')}</li>
            </ul>
            <p>Please reply to this email or contact our team to renew seamlessly.</p>
          </div>`,
        });
        emailSent = true;
      } catch (mailErr) {
        console.warn('[Renewal Reminder] Email send failed:', mailErr.message);
      }
    }

    asset.lastReminderSentAt = new Date();
    asset.lastReminderBucket = classifyBucket(asset.renewalDate, new Date());
    await client.save();

    await logActivity({
      user: req.user._id,
      company: client.tenantCompany || null,
      type: 'email',
      subject: `Renewal Reminder Sent: ${asset.name}`,
      description: messageText,
      relatedTo: { entityType: 'Client', entityId: client._id },
    }).catch(() => {});

    const cleanPhone = String(client.phone || '').replace(/\D/g, '');
    const waDigits = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const whatsappUrl = waDigits.length >= 10
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(messageText)}`
      : null;

    res.json({
      success: true,
      emailSent,
      whatsappUrl,
      message: emailSent
        ? `Renewal reminder email sent to ${client.email}!`
        : 'Reminder logged! Email could not be sent (check SMTP or client email). Use WhatsApp link to notify.',
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.markAssetRenewed = async (req, res) => {
  try {
    const { clientId, assetId } = req.params;
    if (!mongoose.isValidObjectId(clientId) || !mongoose.isValidObjectId(assetId)) {
      return res.status(400).json({ success: false, message: 'Invalid client or asset ID' });
    }
    const query = await applyTenantScope({ _id: clientId }, req.user, 'client');
    const client = await Client.findOne(query);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });

    const asset = client.assets.id(assetId);
    if (!asset) return res.status(404).json({ success: false, message: 'Asset not found' });

    const months = Math.max(1, Math.min(60, Number(req.body?.months) || 12));
    const baseDate = asset.renewalDate && new Date(asset.renewalDate) > new Date()
      ? new Date(asset.renewalDate)
      : new Date();
    const nextDate = req.body?.nextRenewalDate
      ? new Date(req.body.nextRenewalDate)
      : new Date(baseDate.getFullYear(), baseDate.getMonth() + months, baseDate.getDate());

    asset.renewalDate = nextDate;
    asset.status = 'active';
    asset.lastReminderBucket = '';
    asset.updatedAt = new Date();
    client.notes.push({
      content: `Renewed asset "${asset.name}" until ${nextDate.toLocaleDateString('en-IN')}.`,
      addedBy: req.user._id,
      addedAt: new Date(),
    });
    await client.save();

    res.json({
      success: true,
      data: asset,
      message: `Asset renewed until ${nextDate.toLocaleDateString('en-IN')}!`,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};
