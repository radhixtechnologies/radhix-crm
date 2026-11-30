const WhatsAppMessage = require('../models/WhatsAppMessage');
const Employee = require('../models/Employee');
const Notification = require('../models/Notification');
const Lead = require('../models/Lead');
const { sendMetaCloudMessage } = require('../services/whatsappService');
const { normalizePhoneDigits10, findExistingDuplicateLead } = require('../utils/leadIntake');
const { recordLeadRemarkAndFollowUp } = require('../utils/followUpSync');

const sendError = (res, err) =>
  res.status(err.statusCode || 500).json({ success: false, message: err.message });

const persistAndSyncWhatsAppMessage = async ({
  tenantCompany = null,
  lead = null,
  phone,
  contactName = '',
  direction = 'outbound',
  body,
  waMessageId = '',
  status = 'sent',
  senderUser = null,
  actorUser = null,
}) => {
  const digits10 = normalizePhoneDigits10(phone);
  if (!digits10) {
    const err = new Error('Valid 10-digit phone number is required');
    err.statusCode = 400;
    throw err;
  }

  let resolvedLead = lead;
  if (!resolvedLead) {
    resolvedLead = await findExistingDuplicateLead({ tenantCompany, phone: digits10 });
  }

  const msgDoc = await WhatsAppMessage.create({
    tenantCompany: resolvedLead?.tenantCompany || tenantCompany || null,
    lead: resolvedLead?._id || null,
    client: resolvedLead?.convertedToClient || null,
    phoneDigits: digits10,
    displayPhone: String(phone || '').trim() || `+91${digits10}`,
    contactName: contactName || resolvedLead?.name || `+91${digits10}`,
    direction,
    body: String(body || '').trim(),
    waMessageId,
    status,
    senderUser: senderUser || null,
    assignedEmployee: resolvedLead?.assignedTo || null,
    isReadByTeam: direction === 'outbound',
  });

  if (resolvedLead) {
    const prefix = direction === 'inbound' ? '[WhatsApp Client Reply]' : '[WhatsApp Sent]';
    await recordLeadRemarkAndFollowUp({
      lead: resolvedLead,
      user: actorUser || { _id: resolvedLead.createdBy || resolvedLead._id, name: direction === 'inbound' ? (resolvedLead.name || 'Client') : 'WhatsApp Inbox' },
      content: `${prefix} ${msgDoc.body}`,
      remarkType: 'whatsapp',
      createFollowUpTask: false,
    }).catch((err) => console.warn('WhatsApp remark sync warning:', err.message));

    if (direction === 'inbound' && resolvedLead.assignedTo) {
      const emp = await Employee.findById(resolvedLead.assignedTo).select('user').lean();
      if (emp?.user) {
        Notification.create({
          user: emp.user,
          title: `💬 WhatsApp Reply from ${resolvedLead.name}`,
          message: msgDoc.body.slice(0, 140),
          type: 'info',
          actionUrl: `/sales/whatsapp-inbox?phone=${digits10}`,
        }).catch(() => {});
      }
    }
  }

  return { message: msgDoc, lead: resolvedLead };
};

exports.persistAndSyncWhatsAppMessage = persistAndSyncWhatsAppMessage;

// Public Meta WhatsApp Cloud API Webhook Verification
exports.verifyWhatsAppWebhook = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN || '';

  if (mode === 'subscribe' && (!expected || token === expected)) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
};

// Public Meta WhatsApp Cloud API Inbound Messages Webhook
exports.receiveWhatsAppWebhook = async (req, res) => {
  try {
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    let processed = 0;

    for (const entry of entries) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const ch of changes) {
        const val = ch.value || {};
        const profiles = Array.isArray(val.contacts) ? val.contacts : [];
        const messages = Array.isArray(val.messages) ? val.messages : [];

        for (const m of messages) {
          const fromPhone = m.from || '';
          const textBody =
            m.text?.body ||
            m.button?.text ||
            m.interactive?.button_reply?.title ||
            m.interactive?.list_reply?.title ||
            '[Media / Attachment]';
          const prof = profiles.find((p) => p.wa_id === fromPhone);
          const contactName = prof?.profile?.name || '';

          await persistAndSyncWhatsAppMessage({
            phone: fromPhone,
            contactName,
            direction: 'inbound',
            body: textBody,
            waMessageId: m.id || '',
            status: 'received',
          });
          processed += 1;
        }
      }
    }

    res.status(200).json({ success: true, processed });
  } catch (error) {
    console.error('WhatsApp inbound webhook error:', error);
    res.sendStatus(200);
  }
};

exports.getInboxThreads = async (req, res) => {
  try {
    const { search = '' } = req.query;
    const matchStage = {};
    if (req.user?.company) {
      matchStage.$or = [{ tenantCompany: req.user.company }, { tenantCompany: null }];
    }

    const rawThreads = await WhatsAppMessage.aggregate([
      { $match: matchStage },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$phoneDigits',
          phoneDigits: { $first: '$phoneDigits' },
          displayPhone: { $first: '$displayPhone' },
          contactName: { $first: '$contactName' },
          leadId: { $first: '$lead' },
          lastMessage: { $first: '$body' },
          lastDirection: { $first: '$direction' },
          lastMessageAt: { $first: '$createdAt' },
          unreadCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$direction', 'inbound'] }, { $eq: ['$isReadByTeam', false] }] },
                1,
                0,
              ],
            },
          },
          totalMessages: { $sum: 1 },
        },
      },
      { $sort: { lastMessageAt: -1 } },
      { $limit: 100 },
    ]);

    const leadIds = rawThreads.map((t) => t.leadId).filter(Boolean);
    const leadsMap = new Map();
    if (leadIds.length > 0) {
      const leadDocs = await Lead.find({ _id: { $in: leadIds } })
        .select('name status leadTemperature phone company')
        .lean();
      leadDocs.forEach((l) => leadsMap.set(String(l._id), l));
    }

    let threads = rawThreads.map((t) => {
      const leadDoc = t.leadId ? leadsMap.get(String(t.leadId)) || null : null;
      return {
        phoneDigits: t.phoneDigits,
        displayPhone: t.displayPhone || `+91${t.phoneDigits}`,
        contactName: leadDoc?.name || t.contactName || `+91${t.phoneDigits}`,
        lead: leadDoc,
        lastMessage: t.lastMessage,
        lastDirection: t.lastDirection,
        lastMessageAt: t.lastMessageAt,
        unreadCount: t.unreadCount || 0,
        totalMessages: t.totalMessages || 0,
      };
    });

    if (search.trim()) {
      const s = search.trim().toLowerCase();
      threads = threads.filter(
        (t) =>
          t.contactName.toLowerCase().includes(s) ||
          t.phoneDigits.includes(s) ||
          (t.lastMessage || '').toLowerCase().includes(s)
      );
    }

    const totalUnread = threads.reduce((acc, t) => acc + (t.unreadCount || 0), 0);

    // Quick-start leads with phones for starting new threads
    const recentLeads = await Lead.find({
      isDeleted: { $ne: true },
      phone: { $exists: true, $ne: '' },
    })
      .sort({ createdAt: -1 })
      .limit(15)
      .select('name phone company status leadTemperature')
      .lean();

    res.json({
      success: true,
      data: threads,
      totalUnread,
      quickLeads: recentLeads,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getThreadMessages = async (req, res) => {
  try {
    const digits10 = normalizePhoneDigits10(req.params.phone);
    if (!digits10) {
      return res.status(400).json({ success: false, message: 'Invalid phone number' });
    }

    await WhatsAppMessage.updateMany(
      { phoneDigits: digits10, direction: 'inbound', isReadByTeam: false },
      { $set: { isReadByTeam: true } }
    );

    const messages = await WhatsAppMessage.find({ phoneDigits: digits10 })
      .sort({ createdAt: 1 })
      .limit(200)
      .populate('senderUser', 'name email')
      .lean();

    const lead = await findExistingDuplicateLead({ phone: digits10 });

    res.json({
      success: true,
      data: messages,
      lead: lead
        ? {
            _id: lead._id,
            name: lead.name,
            phone: lead.phone,
            company: lead.company,
            status: lead.status,
            leadTemperature: lead.leadTemperature,
            followUpDate: lead.followUpDate,
            followUpTime: lead.followUpTime,
          }
        : null,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.sendInboxReply = async (req, res) => {
  try {
    const { phone, message, leadId = null, contactName = '' } = req.body;
    if (!phone || !message?.trim()) {
      return res.status(400).json({ success: false, message: 'Phone and message are required' });
    }

    const sendRes = await sendMetaCloudMessage(phone, message.trim());
    if (!sendRes.success) {
      return res.status(502).json({ success: false, message: sendRes.error || 'WhatsApp send failed' });
    }

    const leadDoc = leadId ? await Lead.findById(leadId) : null;
    const { message: savedMsg } = await persistAndSyncWhatsAppMessage({
      tenantCompany: req.user?.company || null,
      lead: leadDoc,
      phone,
      contactName,
      direction: 'outbound',
      body: message.trim(),
      waMessageId: sendRes.messageId || '',
      status: sendRes.simulated ? 'simulated' : 'sent',
      senderUser: req.user._id,
      actorUser: req.user,
    });

    res.status(201).json({
      success: true,
      simulated: Boolean(sendRes.simulated),
      data: savedMsg,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.simulateInboundClientReply = async (req, res) => {
  try {
    const { phone, message = 'Hi, please share pricing details & call tomorrow at 4 PM!', contactName = '' } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, message: 'Phone number is required to simulate reply' });
    }

    const { message: savedMsg, lead } = await persistAndSyncWhatsAppMessage({
      tenantCompany: req.user?.company || null,
      phone,
      contactName,
      direction: 'inbound',
      body: message.trim(),
      waMessageId: `sim_in_${Date.now()}`,
      status: 'received',
    });

    res.status(201).json({
      success: true,
      data: savedMsg,
      leadId: lead?._id || null,
      message: lead
        ? `Simulated client reply received & synced to Lead "${lead.name}"!`
        : 'Simulated client reply saved to WhatsApp Inbox!',
    });
  } catch (error) {
    sendError(res, error);
  }
};
