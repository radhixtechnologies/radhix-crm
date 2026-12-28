const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Client = require('../models/Client');
const Contact = require('../models/Contact');
const Invoice = require('../models/Invoice');
const Expense = require('../models/Expense');
const FollowUp = require('../models/FollowUp');
const Ticket = require('../models/Ticket');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const DEMO_PREFIX = '[DEMO] ';

const DEMO_SAMPLE_LEADS = [
  { name: `${DEMO_PREFIX}Aarav Mehta`, phone: '9800001001', email: 'aarav.demo@example.com', company: 'Mehta Solar Pvt Ltd', source: 'meta', status: 'new' },
  { name: `${DEMO_PREFIX}Priya Verma`, phone: '9800001002', email: 'priya.demo@example.com', company: 'Verma Interiors', source: 'website', status: 'contacted' },
  { name: `${DEMO_PREFIX}Rohan Kulkarni`, phone: '9800001003', email: 'rohan.demo@example.com', company: 'Apex Diagnostics', source: 'referral', status: 'qualified' },
];

const DEMO_SAMPLE_CLIENTS = [
  { name: `${DEMO_PREFIX}Sunrise Academy`, email: 'billing@sunrise-demo.example.com', phone: '9800002001', company: 'Sunrise Academy', status: 'active' },
  { name: `${DEMO_PREFIX}Kaveri Logistics`, email: 'accounts@kaveri-demo.example.com', phone: '9800002002', company: 'Kaveri Logistics', status: 'active' },
];

exports.DEMO_PREFIX = DEMO_PREFIX;

exports.calculateProration = ({ currentMonthly = 0, newMonthly = 0, daysRemaining = 15, cycleDays = 30 }) => {
  const safeDays = Math.max(0, Math.min(cycleDays, Number(daysRemaining) || 0));
  const diff = Number(newMonthly || 0) - Number(currentMonthly || 0);
  const prorated = Math.round(((diff / cycleDays) * safeDays) * 100) / 100;
  const gst = prorated > 0 ? Math.round(prorated * 0.18 * 100) / 100 : 0;
  return { daysRemaining: safeDays, diff, proratedSubtotal: prorated, gst, totalDueToday: Math.round((prorated + gst) * 100) / 100 };
};

exports.exportTenantData = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const [leadScope, dealScope, clientScope, contactScope, defScope] = await Promise.all([
      applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'lead'),
      applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'deal'),
      applyTenantScope({}, req.user, 'client'),
      applyTenantScope({}, req.user, 'contact'),
      applyTenantScope({}, req.user, 'default'),
    ]);

    const [leads, deals, clients, contacts, invoices, expenses, tickets] = await Promise.all([
      Lead.find(leadScope).select('-__v').limit(2000).lean(),
      Deal.find(dealScope).select('-__v').limit(2000).lean(),
      Client.find(clientScope).select('-__v').limit(2000).lean(),
      Contact.find(contactScope).select('-__v').limit(2000).lean(),
      Invoice.find(defScope).select('-__v').limit(2000).lean(),
      Expense.find(defScope).select('-__v').limit(2000).lean(),
      Ticket.find(defScope).select('-__v').limit(2000).lean(),
    ]);

    const bundle = {
      exportedAt: new Date().toISOString(),
      workspaceCompanyId: companyId || null,
      formatVersion: '1.0',
      counts: {
        leads: leads.length,
        deals: deals.length,
        clients: clients.length,
        contacts: contacts.length,
        invoices: invoices.length,
        expenses: expenses.length,
        tickets: tickets.length,
      },
      data: { leads, deals, clients, contacts, invoices, expenses, tickets },
    };

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="radhix-crm-export-${stamp}.json"`);
    res.send(JSON.stringify(bundle, null, 2));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.seedDemoData = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const existingDemo = await Lead.countDocuments({
      name: /^\[DEMO\] /,
      ...(companyId ? { tenantCompany: companyId } : { createdBy: req.user._id }),
    });
    if (existingDemo > 0) {
      return res.status(409).json({
        success: false,
        message: 'Sample demo data is already loaded. Clean it up first if you want to reload.',
      });
    }

    const leads = await Lead.insertMany(
      DEMO_SAMPLE_LEADS.map((l) => ({
        ...l,
        tenantCompany: companyId || null,
        createdBy: req.user._id,
      }))
    );

    const clients = await Client.insertMany(
      DEMO_SAMPLE_CLIENTS.map((c) => ({
        ...c,
        tenantCompany: companyId || null,
        createdBy: req.user._id,
      }))
    );

    const deals = await Deal.insertMany([
      {
        tenantCompany: companyId || null,
        createdBy: req.user._id,
        title: `${DEMO_PREFIX}Solar ERP Rollout`,
        name: `${DEMO_PREFIX}Solar ERP Rollout`,
        leadId: leads[0]._id,
        value: 145000,
        stage: 'proposal',
        source: 'ads',
      },
      {
        tenantCompany: companyId || null,
        createdBy: req.user._id,
        title: `${DEMO_PREFIX}Annual CRM Retainer`,
        name: `${DEMO_PREFIX}Annual CRM Retainer`,
        client: clients[0]._id,
        value: 96000,
        stage: 'negotiation',
        source: 'referral',
      },
    ]);

    const followUps = await FollowUp.insertMany([
      {
        type: 'lead',
        relatedId: leads[0]._id,
        title: `${DEMO_PREFIX}Call Aarav for site requirement`,
        scheduledDate: new Date(Date.now() + 86400000),
        typeOfFollowUp: 'call',
        status: 'pending',
        company: companyId || null,
        createdBy: req.user._id,
      },
    ]);

    res.status(201).json({
      success: true,
      message: `Loaded demo pack: ${leads.length} leads, ${clients.length} clients, ${deals.length} deals, ${followUps.length} follow-up!`,
      data: { leads: leads.length, clients: clients.length, deals: deals.length, followUps: followUps.length },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.cleanupDemoData = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const tenantFilter = companyId ? { tenantCompany: companyId } : { createdBy: req.user._id };
    const [leadDel, dealDel, clientDel, fuDel] = await Promise.all([
      Lead.deleteMany({ ...tenantFilter, name: /^\[DEMO\] / }),
      Deal.deleteMany({ ...tenantFilter, title: /^\[DEMO\] / }),
      Client.deleteMany({ ...tenantFilter, name: /^\[DEMO\] / }),
      FollowUp.deleteMany({ createdBy: req.user._id, title: /^\[DEMO\] / }),
    ]);

    const total = (leadDel.deletedCount || 0) + (dealDel.deletedCount || 0) + (clientDel.deletedCount || 0) + (fuDel.deletedCount || 0);
    res.json({
      success: true,
      message: `Removed ${total} demo records safely. Real workspace data is untouched!`,
      data: {
        leads: leadDel.deletedCount || 0,
        deals: dealDel.deletedCount || 0,
        clients: clientDel.deletedCount || 0,
        followUps: fuDel.deletedCount || 0,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
