const mongoose = require('mongoose');
const SavedReport = require('../models/SavedReport');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Invoice = require('../models/Invoice');
const Expense = require('../models/Expense');
const Employee = require('../models/Employee');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const MODEL_MAP = {
  leads: { Model: Lead, scopeType: 'lead', defaultCols: ['name', 'phone', 'email', 'source', 'status', 'createdAt'] },
  deals: { Model: Deal, scopeType: 'deal', defaultCols: ['title', 'name', 'stage', 'value', 'status', 'createdAt'] },
  invoices: { Model: Invoice, scopeType: 'default', defaultCols: ['invoiceNumber', 'status', 'subtotal', 'tax', 'total', 'dueDate'] },
  expenses: { Model: Expense, scopeType: 'default', defaultCols: ['title', 'category', 'vendor', 'total', 'status', 'date'] },
  employees: { Model: Employee, scopeType: 'employee', defaultCols: ['employeeId', 'department', 'designation', 'status', 'joiningDate'] },
};

exports.listReports = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    res.json({ success: true, data: await SavedReport.find(query).sort({ createdAt: -1 }).lean() });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createReport = async (req, res) => {
  try {
    const { name, module = 'leads', columns = [], schedule = 'none', recipientEmails = [] } = req.body || {};
    if (!name || !MODEL_MAP[module]) {
      return res.status(400).json({ success: false, message: 'Valid report name and module are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const cols = Array.isArray(columns) && columns.length ? columns : MODEL_MAP[module].defaultCols;
    const doc = await SavedReport.create({
      company: companyId || null,
      name: String(name).trim(),
      module,
      columns: cols,
      schedule: ['none', 'daily', 'weekly', 'monthly'].includes(schedule) ? schedule : 'none',
      recipientEmails: Array.isArray(recipientEmails) ? recipientEmails.filter(Boolean) : [],
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Report "${doc.name}" saved!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.runReport = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const report = await SavedReport.findOne(scoped).lean();
    if (!report) return res.status(404).json({ success: false, message: 'Report not found' });

    const cfg = MODEL_MAP[report.module];
    const dataScope = await applyTenantScope(
      report.module === 'leads' || report.module === 'deals' ? { isDeleted: { $ne: true } } : {},
      req.user,
      cfg.scopeType
    );
    const rows = await cfg.Model.find(dataScope)
      .select(report.columns.join(' '))
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    res.json({ success: true, data: { report, rows } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteReport = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await SavedReport.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Report not found' });
    res.json({ success: true, message: 'Saved report deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
